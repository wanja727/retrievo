package app.retrievo.reminder;

import app.retrievo.common.ServiceDates;
import app.retrievo.learning.ReviewDue;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 복습 알림. 사용자의 알림 설정과 브라우저 구독을 저장하고, 받을 시각이 된 사용자에게 알림을 보낸다.
 *
 * <ul>
 *   <li>보내는 대상: 알림을 켰고, 구독한 브라우저가 있고, 오늘 복습할 질문이 있고, 오늘 아직 복습하지 않은 사람</li>
 *   <li>하루에 한 번만 보낸다. 보내기 전에 last_sent_date를 오늘로 바꾸고, 바꾼 쪽만 보낸다.
 *       그래서 같은 시각에 두 번 불려도 한 번만 가고, 전송에 실패한 날은 다시 보내지 않는다 (두 번 가는 것보다 낫다)</li>
 *   <li>발송은 Cloud Scheduler가 30분마다(정각과 30분) 부른다. 한 번을 놓쳐도 CATCH_UP_HOURS 안에는 다음 호출이 보낸다</li>
 *   <li>알림 내용에는 복습할 질문 수와 레슨 제목만 넣는다. 닉네임, 질문, 답은 넣지 않는다. 문구는 {@link ReminderCopy}</li>
 * </ul>
 */
@Service
public class Reminders {

    private static final Logger log = LoggerFactory.getLogger(Reminders.class);

    /** 알림을 받을 수 있는 시각(한국 시간). 서비스 날짜가 바뀌는 새벽 4시 앞뒤와 자는 시간은 고르지 못한다 */
    static final int FIRST_HOUR = 6;
    static final int LAST_HOUR = 23;
    /** 받을 시각은 30분 단위로 고른다. 발송을 부르는 간격과 같아야 한다 (Cloud Scheduler retrievo-reminders) */
    static final int MINUTE_STEP = 30;
    /**
     * 처음 켤 때의 시각. 저녁을 먹고 쉬는 때라 3분을 내기 쉽고, 하루가 끝나는 새벽 4시까지 여유가 있다.
     * 아침은 출근과 등교 준비로 알림을 넘기기 쉽다고 보았다. 근거 자료 없이 정한 값이라 받는 시각별 반응을 보고 고친다
     */
    static final int DEFAULT_HOUR = 20;
    /** 받을 시각에서 이만큼 지난 호출까지는 늦게라도 보낸다. 더 늦으면 그날은 보내지 않는다 */
    static final int CATCH_UP_HOURS = 2;
    /** 한 사용자가 알림을 받는 브라우저 수의 상한. 넘으면 오래된 것부터 지운다 */
    static final int MAX_SUBSCRIPTIONS = 10;
    /** 알림을 눌렀을 때 여는 화면. 오늘의 복습 */
    private static final String REVIEW_URL = "/check";

    private final JdbcClient jdbc;
    private final Clock clock;
    private final PushSender sender;
    private final ReviewDue reviewDue;
    private final ObjectMapper json;
    private final List<String> allowedHosts;

    Reminders(JdbcClient jdbc, Clock clock, PushSender sender, ReviewDue reviewDue, ObjectMapper json,
            @Value("${retrievo.push.allowed-hosts}") List<String> allowedHosts) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.sender = sender;
        this.reviewDue = reviewDue;
        this.json = json;
        this.allowedHosts = allowedHosts;
    }

    /** hour, minute: 알림을 받을 시각(한국 시간). minute은 0 또는 30 */
    public record Setting(boolean enabled, int hour, int minute) {
    }

    public Setting setting(long userId) {
        return jdbc.sql("select enabled, hour, minute from reminder_setting where user_id = ?")
                .param(userId)
                .query((rs, n) -> new Setting(rs.getBoolean("enabled"), rs.getInt("hour"), rs.getInt("minute")))
                .optional()
                .orElse(new Setting(false, DEFAULT_HOUR, 0));
    }

    /**
     * 알림 설정을 저장한다. 고른 시각이 오늘 이미 지났으면 오늘은 보낸 것으로 해 두어 내일부터 보낸다.
     * 그러지 않으면 밤 9시에 "저녁 8시"로 켠 사람이 다음 호출에 바로 알림을 받는다
     */
    public Setting save(long userId, boolean enabled, int hour, int minute) {
        if (hour < FIRST_HOUR || hour > LAST_HOUR) {
            throw new IllegalArgumentException("알림 시각은 " + FIRST_HOUR + "시부터 " + LAST_HOUR + "시까지다");
        }
        if (minute < 0 || minute >= 60 || minute % MINUTE_STEP != 0) {
            throw new IllegalArgumentException("알림 시각의 분은 " + MINUTE_STEP + "분 단위다");
        }
        Instant now = clock.instant();
        LocalDate today = ServiceDates.of(now);
        int nowHour = now.atZone(ServiceDates.ZONE).getHour();
        int nowMinutes = nowHour * 60 + now.atZone(ServiceDates.ZONE).getMinute();
        // 자정부터 새벽 4시 전까지는 아직 어제의 서비스 날짜다. 그날의 받을 시각은 모두 지났다
        boolean passed = nowHour < ServiceDates.DAY_START_HOUR || hour * 60 + minute <= nowMinutes;
        jdbc.sql("""
                        insert into reminder_setting (user_id, enabled, hour, minute, last_sent_date, updated_at)
                        values (:user, :enabled, :hour, :minute, :sent, :now)
                        on conflict (user_id) do update
                        set enabled = excluded.enabled, hour = excluded.hour, minute = excluded.minute,
                            updated_at = excluded.updated_at,
                            last_sent_date = coalesce(excluded.last_sent_date, reminder_setting.last_sent_date)
                        """)
                .param("user", userId)
                .param("enabled", enabled)
                .param("hour", hour)
                .param("minute", minute)
                .param("sent", passed ? today : null, java.sql.Types.DATE)
                .param("now", Timestamp.from(now))
                .update();
        return new Setting(enabled, hour, minute);
    }

    /**
     * 이 브라우저의 구독을 저장한다. 같은 브라우저(endpoint)가 이미 있으면 주인과 키를 바꾼다:
     * 한 브라우저에서 다른 사용자가 로그인해 알림을 켠 경우다
     */
    @Transactional
    public void subscribe(long userId, String endpoint, String p256dh, String auth) {
        checkEndpoint(endpoint);
        checkKeys(p256dh, auth);
        jdbc.sql("""
                        insert into push_subscription (user_id, endpoint, p256dh, auth, created_at)
                        values (?, ?, ?, ?, ?)
                        on conflict (endpoint) do update
                        set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
                        """)
                .params(userId, endpoint, p256dh, auth, Timestamp.from(clock.instant()))
                .update();
        jdbc.sql("""
                        delete from push_subscription
                        where user_id = ? and id not in
                            (select id from push_subscription where user_id = ? order by id desc limit ?)
                        """)
                .params(userId, userId, MAX_SUBSCRIPTIONS)
                .update();
    }

    public void unsubscribe(long userId, String endpoint) {
        jdbc.sql("delete from push_subscription where user_id = ? and endpoint = ?").params(userId, endpoint).update();
    }

    /**
     * 서버가 이 주소로 요청을 보내게 되므로, 알려진 푸시 서비스의 https 주소만 받는다.
     * 아무 주소나 받으면 서버를 시켜 안쪽 주소를 찌르게 할 수 있다 (SSRF)
     */
    private void checkEndpoint(String endpoint) {
        String host;
        try {
            URI uri = URI.create(endpoint);
            host = "https".equals(uri.getScheme()) && uri.getUserInfo() == null && uri.getPort() == -1
                    ? uri.getHost() : null;
        } catch (IllegalArgumentException e) {
            host = null;
        }
        String found = host == null ? "" : host.toLowerCase();
        boolean allowed = allowedHosts.stream().anyMatch(a -> found.equals(a) || found.endsWith("." + a));
        if (!allowed) {
            // 새 브라우저의 푸시 서비스일 수 있다. 기록을 보고 retrievo.push.allowed-hosts에 더한다
            log.warn("알 수 없는 푸시 서비스의 구독을 받지 않았다: {}", found);
            throw new IllegalArgumentException("지원하지 않는 푸시 서비스다");
        }
    }

    private static void checkKeys(String p256dh, String auth) {
        try {
            WebPushCrypto.publicKey(WebPushCrypto.decode(p256dh));
            if (WebPushCrypto.decode(auth).length != 16) {
                throw new IllegalArgumentException("auth는 16바이트다");
            }
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("구독의 키를 읽지 못했다", e);
        }
    }

    /** considered: 받을 시각이 된 사용자 수. notified: 알림을 보낸 사용자 수. expired: 지운 구독 수. failed: 실패한 전송 수 */
    public record Outcome(int considered, int notified, int expired, int failed) {
    }

    /** 받을 시각이 된 사용자에게 알림을 보낸다. 같은 날 여러 번 불려도 한 사용자에게 한 번만 보낸다 */
    public Outcome sendDue() {
        if (!sender.enabled()) {
            return new Outcome(0, 0, 0, 0);
        }
        Instant now = clock.instant();
        LocalDate today = ServiceDates.of(now);
        int hour = now.atZone(ServiceDates.ZONE).getHour();
        int minutes = hour * 60 + now.atZone(ServiceDates.ZONE).getMinute();
        // 자정부터 새벽 4시 전까지는 서비스 날짜가 어제라서, 시각만 비교하면 걸리는 사용자가 없다 (받을 시각은 6시부터다)
        List<Long> users = jdbc.sql("""
                        select s.user_id from reminder_setting s
                        where s.enabled and s.hour * 60 + s.minute between ? and ?
                          and (s.last_sent_date is null or s.last_sent_date < ?)
                          and exists (select 1 from push_subscription p where p.user_id = s.user_id)
                        order by s.user_id
                        """)
                .params(minutes - CATCH_UP_HOURS * 60, minutes, today)
                .query(Long.class).list();
        int notified = 0;
        int expired = 0;
        int failed = 0;
        for (long userId : users) {
            ReviewDue.Today reviews = reviewDue.of(userId, today);
            if (reviews.done() > 0 || reviews.due() == 0) {
                continue;
            }
            int claimed = jdbc.sql("""
                            update reminder_setting set last_sent_date = ?
                            where user_id = ? and (last_sent_date is null or last_sent_date < ?)
                            """)
                    .params(today, userId, today).update();
            if (claimed == 0) {
                continue;
            }
            String payload = payload(userId, today, reviews.due());
            boolean reached = false;
            for (Subscription s : subscriptions(userId)) {
                switch (sender.send(new PushSender.Target(s.endpoint(), s.p256dh(), s.auth()), payload)) {
                    case SENT -> reached = true;
                    case GONE -> {
                        jdbc.sql("delete from push_subscription where id = ?").param(s.id()).update();
                        expired++;
                    }
                    case FAILED -> failed++;
                }
            }
            if (reached) {
                notified++;
            }
        }
        Outcome outcome = new Outcome(users.size(), notified, expired, failed);
        log.info("복습 알림: {}, 대상 {}명, 보냄 {}명, 지운 구독 {}개, 실패 {}건",
                "%d시 %02d분".formatted(hour, minutes % 60), outcome.considered(),
                outcome.notified(), outcome.expired(), outcome.failed());
        return outcome;
    }

    /**
     * 사용자가 "나" 화면에서 누르는 시험 알림. 알림이 실제로 오는지 복습할 날을 기다리지 않고 확인한다.
     * 이 사용자의 브라우저에만 보낸다. 닿은 브라우저 수를 돌려준다
     */
    public int sendTest(long userId) {
        Map<String, String> note = new LinkedHashMap<>();
        note.put("title", "알림이 켜졌어요");
        note.put("body", "복습할 질문이 있는 날 이렇게 알려 드릴게요.");
        // 복습 알림과 같은 화면을 연다. 시험이 실제 알림이 어디로 가는지까지 보여 준다
        note.put("url", REVIEW_URL);
        String payload = write(note);
        int reached = 0;
        for (Subscription s : subscriptions(userId)) {
            PushSender.Result result = sender.send(new PushSender.Target(s.endpoint(), s.p256dh(), s.auth()), payload);
            if (result == PushSender.Result.SENT) {
                reached++;
            } else if (result == PushSender.Result.GONE) {
                jdbc.sql("delete from push_subscription where id = ?").param(s.id()).update();
            }
        }
        return reached;
    }

    private record Subscription(long id, String endpoint, String p256dh, String auth) {
    }

    private List<Subscription> subscriptions(long userId) {
        return jdbc.sql("select id, endpoint, p256dh, auth from push_subscription where user_id = ? order by id")
                .param(userId)
                .query((rs, n) -> new Subscription(rs.getLong("id"), rs.getString("endpoint"), rs.getString("p256dh"),
                        rs.getString("auth")))
                .list();
    }

    /** service worker(frontend/public/sw.js)가 읽는 알림 내용. url은 알림을 눌렀을 때 열 화면 */
    private String payload(long userId, LocalDate today, int due) {
        ReviewDue.First first = reviewDue.first(userId, today);
        long overdueDays = ChronoUnit.DAYS.between(first.dueDate(), today);
        // 사용자 번호와 날짜를 더해 고른다. 같은 사람에게 날마다 다른 문구가 간다
        ReminderCopy.Note copy = ReminderCopy.of(due, first.lessonTitle(), overdueDays, userId + today.toEpochDay());
        Map<String, String> note = new LinkedHashMap<>();
        note.put("title", copy.title());
        note.put("body", copy.body());
        note.put("url", REVIEW_URL);
        return write(note);
    }

    private String write(Map<String, String> note) {
        try {
            return json.writeValueAsString(note);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}

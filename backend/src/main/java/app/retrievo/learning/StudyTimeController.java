package app.retrievo.learning;

import app.retrievo.auth.CurrentUser;
import app.retrievo.common.ServiceDates;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 학습한 시간 (study_time). 화면이 잰 시간을 조금씩 보내면 오늘(서비스 날짜)의 합계에 더한다.
 * 화면은 레슨 본문, 복습, 카드 복습, 면접 대비를 보고 있고 조작이 이어지는 동안만 센다.
 * 추정한 값이 아니라 잰 값이다 (1장 "숫자는 측정한 것만"). 다만 화면이 보내는 값이라 서버는 크기만 확인한다
 */
@RestController
public class StudyTimeController {

    /** 한 번에 받는 가장 긴 시간(초). 화면은 30초마다 보낸다. 보내지 못해 밀린 것을 생각해 넉넉히 둔다 */
    static final int MAX_SECONDS = 300;

    /** 하루에 쌓이는 가장 긴 시간(초) */
    static final int DAY_SECONDS = 24 * 60 * 60;

    private final JdbcClient jdbc;
    private final Clock clock;

    StudyTimeController(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public record AddRequest(@Min(1) @Max(MAX_SECONDS) int seconds) {
    }

    @PostMapping("/api/me/study-time")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void add(@CurrentUser long userId, @Valid @RequestBody AddRequest request) {
        jdbc.sql("""
                        insert into study_time (user_id, service_date, seconds) values (?, ?, ?)
                        on conflict (user_id, service_date)
                        do update set seconds = least(study_time.seconds + excluded.seconds, ?)
                        """)
                .params(userId, ServiceDates.today(clock), request.seconds(), DAY_SECONDS)
                .update();
    }

    /** 하루에 학습한 시간(초) */
    public record Day(LocalDate date, int seconds) {
    }

    /** from(포함)부터 학습한 시간이 있는 날을 날짜순으로. 기록 화면이 쓴다 */
    List<Day> since(long userId, LocalDate from) {
        return jdbc.sql("""
                        select service_date, seconds from study_time
                        where user_id = ? and service_date >= ? and seconds > 0
                        order by service_date
                        """)
                .params(userId, from)
                .query((rs, n) -> new Day(rs.getObject("service_date", LocalDate.class), rs.getInt("seconds")))
                .list();
    }
}

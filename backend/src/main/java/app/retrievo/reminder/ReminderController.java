package app.retrievo.reminder;

import app.retrievo.auth.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** 복습 알림: 화면이 쓰는 설정, 브라우저 구독 넣고 빼기, Cloud Scheduler가 부르는 발송 */
@RestController
public class ReminderController {

    private final Reminders reminders;
    private final PushSender sender;
    private final ReminderCaller caller;

    ReminderController(Reminders reminders, PushSender sender, ReminderCaller caller) {
        this.reminders = reminders;
        this.sender = sender;
        this.caller = caller;
    }

    /** enabled: 서버가 알림을 보낼 수 있는지 (VAPID 키가 있는지). publicKey: 브라우저가 구독할 때 쓰는 공개 키 */
    public record PushConfig(boolean enabled, String publicKey) {
    }

    @GetMapping("/api/push/config")
    public PushConfig config() {
        return new PushConfig(sender.enabled(), sender.publicKey());
    }

    @GetMapping("/api/me/reminder")
    public Reminders.Setting setting(@CurrentUser long userId) {
        return reminders.setting(userId);
    }

    /** minute이 없으면 0, 곧 정각이다. 30분 단위를 모르는 옛 화면이 그렇게 보낸다 */
    public record SettingRequest(boolean enabled,
            @Min(Reminders.FIRST_HOUR) @Max(Reminders.LAST_HOUR) int hour, int minute) {
    }

    @PutMapping("/api/me/reminder")
    public Reminders.Setting save(@CurrentUser long userId, @Valid @RequestBody SettingRequest request) {
        try {
            return reminders.save(userId, request.enabled(), request.hour(), request.minute());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    /** 브라우저의 PushSubscription에서 꺼낸 값. p256dh와 auth는 base64url */
    public record SubscriptionRequest(@NotBlank @Size(max = 1000) String endpoint,
            @NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {
    }

    @PostMapping("/api/me/push-subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void subscribe(@CurrentUser long userId, @Valid @RequestBody SubscriptionRequest request) {
        if (!sender.enabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "알림을 보낼 수 없는 서버다");
        }
        try {
            reminders.subscribe(userId, request.endpoint(), request.p256dh(), request.auth());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
    }

    public record EndpointRequest(@NotBlank @Size(max = 1000) String endpoint) {
    }

    /** 이 브라우저의 구독을 지운다. 주소가 길어 경로에 넣지 않고 본문으로 받는다 */
    @PostMapping("/api/me/push-subscriptions/remove")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsubscribe(@CurrentUser long userId, @Valid @RequestBody EndpointRequest request) {
        reminders.unsubscribe(userId, request.endpoint());
    }

    /** sent: 시험 알림이 닿은 브라우저 수. 0이면 구독한 브라우저가 없거나 보내지 못했다 */
    public record TestResult(int sent) {
    }

    /** 내 브라우저에 시험 알림을 보낸다. 알림을 켠 뒤 실제로 오는지 확인하는 데 쓴다 */
    @PostMapping("/api/me/reminder/test")
    public TestResult test(@CurrentUser long userId) {
        if (!sender.enabled()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "알림을 보낼 수 없는 서버다");
        }
        return new TestResult(reminders.sendTest(userId));
    }

    /**
     * Cloud Scheduler가 30분마다 부른다. 받을 시각이 된 사용자에게 알림을 보낸다.
     * 로그인 없이 열려 있어서 OIDC 토큰으로 부른 쪽을 확인한다. 같은 날 다시 불려도 두 번 보내지 않는다
     */
    @PostMapping("/api/reminders/send")
    public Reminders.Outcome send(@RequestHeader(value = "Authorization", required = false) String authorization) {
        if (!caller.verify(authorization)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "확인할 수 없는 호출이다");
        }
        return reminders.sendDue();
    }
}

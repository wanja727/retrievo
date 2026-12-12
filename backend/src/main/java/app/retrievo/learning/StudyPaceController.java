package app.retrievo.learning;

import app.retrievo.auth.CurrentUser;
import app.retrievo.common.ServiceDates;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Clock;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** 하루 학습량을 고른다 ({@link StudyPace}). 지금 값은 오늘 화면의 응답({@link HomeController.Home})에 실려 간다 */
@RestController
public class StudyPaceController {

    private final StudyPace pace;
    private final Clock clock;

    StudyPaceController(StudyPace pace, Clock clock) {
        this.pace = pace;
        this.clock = clock;
    }

    /** lessons: 하루에 배울 새 레슨 수 */
    public record PaceRequest(@Min(StudyPace.DEFAULT_LESSONS) @Max(StudyPace.MAX_LESSONS) int lessons) {
    }

    /** 오늘부터 쓴다. 오늘 할 일과 오늘의 복습 한도가 바로 바뀌고, 지난 날의 기록은 그대로다 */
    @PutMapping("/api/me/pace")
    @Transactional
    public StudyPace.Pace choose(@CurrentUser long userId, @Valid @RequestBody PaceRequest request) {
        return pace.choose(userId, request.lessons(), ServiceDates.today(clock), clock.instant());
    }
}

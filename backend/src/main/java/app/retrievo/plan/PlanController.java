package app.retrievo.plan;

import app.retrievo.auth.CurrentUser;
import java.time.Instant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PlanController {

    private final Plans plans;

    PlanController(Plans plans) {
        this.plans = plans;
    }

    /**
     * 화면이 보는 내 요금제.
     * plan: 유효한 이용권의 종류(MONTHLY, YEARLY, PASS_3M, GRANT), 없으면 FREE. until: 그 이용권이 끝나는 때.
     * enforced: 무료 제한을 적용하는지 (결제를 붙이기 전에는 false라 모두 열려 있다).
     * full: 모든 레슨을 복습할 수 있는지. freeLessonsPerUnit: full이 아닐 때 과정마다 복습하는 레슨 수.
     * dailyGrading: 하루 채점 한도
     */
    public record MyPlan(String plan, Instant until, boolean enforced, boolean full, int freeLessonsPerUnit,
            int dailyGrading) {

        static MyPlan of(Plans.Access access) {
            Plans.Grant grant = access.grant();
            return new MyPlan(grant == null ? "FREE" : grant.plan(), grant == null ? null : grant.expiresAt(),
                    access.enforced(), access.full(), access.freeLessonsPerUnit(), access.dailyGrading());
        }
    }

    @GetMapping("/api/me/plan")
    public MyPlan plan(@CurrentUser long userId) {
        return MyPlan.of(plans.access(userId));
    }
}

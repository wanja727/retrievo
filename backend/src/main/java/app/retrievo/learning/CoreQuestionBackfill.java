package app.retrievo.learning;

import app.retrievo.content.AfterContentImport;
import java.time.Clock;
import java.sql.Timestamp;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 개념 단위로 쌓인 복습 일정(concept_progress)을 핵심 질문 단위(core_question_progress)로 옮긴다 (ADR-027).
 * 핵심 질문은 서버가 켜질 때 문제 파일에서 가져오므로 DB 마이그레이션에서는 옮길 수 없어서, 가져오기가 끝난 뒤에 한다.
 *
 * <ul>
 *   <li>이미 배운 레슨의 핵심 질문 가운데 일정이 없는 것에만 일정을 만든다. 있는 일정은 건드리지 않아서 여러 번 돌려도 같다
 *   <li>예정일은 그대로 옮긴다. 단계는 다음에 볼 확인의 번호로 바꾼다: 3일 확인을 기다리던 것은 2단계(3일),
 *       7일은 3단계(7일), 21일은 4단계(18일. 이미 잡힌 날짜에 묻는다), 졸업은 졸업
 *   <li>이미 배운 레슨에 핵심 질문이 새로 생겨도 같은 방식으로 일정이 생긴다
 * </ul>
 *
 * 화면이 핵심 질문 단위의 복습으로 옮겨 가고 개념 단위의 표를 지울 때 함께 지운다.
 */
@Component
class CoreQuestionBackfill implements AfterContentImport {

    private static final Logger log = LoggerFactory.getLogger(CoreQuestionBackfill.class);

    private final JdbcClient jdbc;
    private final Clock clock;

    CoreQuestionBackfill(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void afterContentImport() {
        // 레슨에 개념이 둘이면 둘 다 배운 경우에만 옮기고, 덜 나아간 쪽의 단계와 더 이른 예정일을 따른다
        int created = jdbc.sql("""
                        insert into core_question_progress
                            (user_id, core_question_id, stage, best_stage, learned_on, due_date, graduated_at,
                             updated_at)
                        select p.user_id, cq.id,
                               least(min(p.stage) + 1, 5),
                               least(min(p.best_stage) + 1, 5),
                               coalesce(min(p.learned_on), min(p.updated_at)::date),
                               case when min(p.stage) < 4 then min(p.due_date) end,
                               case when min(p.stage) >= 4 then max(p.graduated_at) end,
                               ?
                        from concept_progress p
                        join concept c on c.id = p.concept_id
                        join core_question cq on cq.lesson_id = c.lesson_id and cq.active
                        group by p.user_id, cq.id
                        having bool_and(p.stage >= 1)
                        on conflict do nothing
                        """)
                .param(Timestamp.from(clock.instant()))
                .update();
        if (created > 0) {
            log.info("개념 단위의 복습 일정을 핵심 질문 {}개의 일정으로 옮겼다", created);
        }
    }
}

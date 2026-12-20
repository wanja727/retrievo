package app.retrievo.support;

import app.retrievo.feedback.FeedbackResultsCaller;
import app.retrievo.plan.PushAuthenticator;
import app.retrievo.reminder.ReminderCaller;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/**
 * 통합 테스트 기반. 실제 PostgreSQL(Testcontainers)에 Flyway 마이그레이션을 적용한 상태에서 돈다.
 * 테스트마다 모든 테이블을 비우고(사용자와 레슨을 가리키는 표는 cascade로 함께 비운다), 시각은 2026-11-17 10:00 KST에서 시작한다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({TestcontainersConfig.class, IntegrationTest.ClockOverride.class})
public abstract class IntegrationTest {

    public static final Instant START = Instant.parse("2026-11-17T01:00:00Z");

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected MutableClock clock;

    @Autowired
    protected FakeAnswerGrader grader;

    @Autowired
    protected FakePlayDeveloperApi play;

    @Autowired
    protected FakePushSender push;

    @BeforeEach
    void resetDatabaseAndClock() {
        jdbc.execute("""
                truncate table concept_progress, delayed_check, answer_submission, question_version, question,
                    concept, lesson, unit, subject, user_identity, users
                restart identity cascade
                """);
        clock.set(START);
        grader.reset();
        play.reset();
        push.reset();
    }

    protected long createUser(String nickname) {
        return jdbc.queryForObject(
                "insert into users (nickname) values (?) returning id", Long.class, nickname);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class ClockOverride {

        @Bean
        @Primary
        MutableClock mutableClock() {
            return new MutableClock(START);
        }

        /** 핵심 질문의 답을 채점하는 모델 대신 쓴다. 테스트는 모델을 부르지 않는다 */
        @Bean
        @Primary
        FakeAnswerGrader fakeAnswerGrader() {
            return new FakeAnswerGrader();
        }

        /** Google Play Developer API 대신 쓴다. 테스트는 Google을 부르지 않는다 */
        @Bean
        @Primary
        FakePlayDeveloperApi fakePlayDeveloperApi() {
            return new FakePlayDeveloperApi();
        }

        /** 실시간 알림의 토큰 확인 대신 쓴다. "Bearer pubsub-ok"만 믿는다 */
        @Bean
        @Primary
        PushAuthenticator fakePushAuthenticator() {
            return header -> "Bearer pubsub-ok".equals(header);
        }

        /** 푸시 서비스(Google, Apple, Mozilla) 대신 쓴다. 테스트는 알림을 실제로 보내지 않는다 */
        @Bean
        @Primary
        FakePushSender fakePushSender() {
            return new FakePushSender();
        }

        /** 알림 발송을 부른 쪽의 토큰 확인 대신 쓴다. "Bearer scheduler-ok"만 믿는다 */
        @Bean
        @Primary
        ReminderCaller fakeReminderCaller() {
            return header -> "Bearer scheduler-ok".equals(header);
        }

        /** 의견의 처리 결과를 보낸 쪽의 토큰 확인 대신 쓴다. "Bearer actions-ok"만 믿는다 */
        @Bean
        @Primary
        FeedbackResultsCaller fakeFeedbackResultsCaller() {
            return header -> "Bearer actions-ok".equals(header);
        }
    }
}

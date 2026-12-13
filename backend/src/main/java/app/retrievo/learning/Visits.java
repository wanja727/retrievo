package app.retrievo.learning;

import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 앱을 연 날의 기록 (user_visit). 오늘 화면을 열면 그 서비스 날짜에 한 줄이 남는다.
 * 화면에는 보여 주지 않는다: 열기만 한 날은 학습한 날이 아니다. 운영 지표로만 쓴다 (docs/ops-records.md).
 * 날짜만 남기고 시각, IP, 기기는 남기지 않는다
 */
@Component
public class Visits {

    private static final Logger log = LoggerFactory.getLogger(Visits.class);

    private final JdbcClient jdbc;

    Visits(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 오늘 들어왔다고 남긴다. 이미 있으면 그대로다.
     * 읽기만 하는 요청(오늘 화면) 안에서 불리므로 따로 트랜잭션을 연다. 남기지 못해도 화면은 그대로 보여 준다
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(long userId, LocalDate today) {
        try {
            jdbc.sql("insert into user_visit (user_id, service_date) values (?, ?) on conflict do nothing")
                    .params(userId, today).update();
        } catch (DataAccessException e) {
            log.warn("방문 기록을 남기지 못했다: user={}", userId, e);
        }
    }
}

package app.retrievo.content;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CoreQuestionRepository extends JpaRepository<CoreQuestion, Long> {

    Optional<CoreQuestion> findByExternalKey(String externalKey);

    List<CoreQuestion> findByLessonId(Long lessonId);
}

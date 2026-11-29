package app.retrievo.content;

/**
 * 서버가 켜질 때 문제 가져오기가 끝난 뒤(건너뛴 경우도 포함) 할 일.
 * 다른 모듈이 콘텐츠에 맞춰 자기 데이터를 정리할 때 구현한다. 서버가 요청을 받기 전에 실행된다.
 */
public interface AfterContentImport {

    void afterContentImport();
}

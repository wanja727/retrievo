package app.retrievo.auth;

/**
 * 사용자를 가리키는 데이터를 가진 모듈이 구현한다. 계정을 지울 때 {@link AccountDeletion}이
 * users 행을 지우기 전에, 같은 트랜잭션 안에서 부른다. auth가 다른 모듈의 표를 알지 않게 하려는 경계다.
 */
public interface UserDataOwner {

    void deleteUserData(long userId);
}

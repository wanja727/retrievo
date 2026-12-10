package app.retrievo.auth;

import java.util.Map;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Service;

/**
 * 카카오, Google, 네이버가 준 사용자 정보로 Retrievo 사용자를 찾거나 만든다.
 * 로그인한 곳마다 사용자가 따로다: 같은 사람이 카카오와 Google로 각각 로그인하면 계정이 둘 생긴다.
 * 이메일을 받지 않아서 같은 사람인지 알 길이 없다
 */
@Service
public class SocialUserService extends DefaultOAuth2UserService {

    /** 로그인한 곳이 준 것 중 쓰는 값. nickname은 없을 수 있다 */
    private record Profile(String provider, Object id, String nickname) {
    }

    private final UserAccounts accounts;

    SocialUserService(UserAccounts accounts) {
        this.accounts = accounts;
    }

    @Override
    public OAuth2User loadUser(OAuth2UserRequest request) {
        return toUser(request.getClientRegistration().getRegistrationId(), super.loadUser(request).getAttributes());
    }

    /** registrationId: application.yml의 등록 이름(kakao, google, naver) */
    RetrievoUser toUser(String registrationId, Map<String, Object> attributes) {
        Profile profile = switch (registrationId) {
            case "kakao" -> kakao(attributes);
            case "google" -> google(attributes);
            case "naver" -> naver(attributes);
            default -> throw new IllegalStateException("모르는 로그인 수단: " + registrationId);
        };
        if (profile.id() == null) {
            throw new IllegalStateException(profile.provider() + " 사용자 id가 없다");
        }
        long userId = accounts.findOrCreate(profile.provider(), profile.id().toString(), profile.nickname());
        return new RetrievoUser(userId);
    }

    /**
     * 카카오: {"id": 123, "kakao_account": {"profile": {"nickname": "..."}}}.
     * 닉네임은 동의 항목이라 없을 수 있다
     */
    private static Profile kakao(Map<String, Object> attributes) {
        String nickname = null;
        if (attributes.get("kakao_account") instanceof Map<?, ?> account
                && account.get("profile") instanceof Map<?, ?> profile
                && profile.get("nickname") instanceof String value) {
            nickname = value;
        } else if (attributes.get("properties") instanceof Map<?, ?> properties
                && properties.get("nickname") instanceof String value) {
            nickname = value;
        }
        return new Profile("KAKAO", attributes.get("id"), nickname);
    }

    /** Google: {"sub": "1098...", "name": "..."}. 닉네임이 따로 없어서 이름을 쓴다 */
    private static Profile google(Map<String, Object> attributes) {
        return new Profile("GOOGLE", attributes.get("sub"), attributes.get("name") instanceof String name ? name : null);
    }

    /**
     * 네이버: {"resultcode": "00", "response": {"id": "...", "nickname": "..."}}.
     * 별명은 동의 항목이라 없을 수 있다
     */
    private static Profile naver(Map<String, Object> attributes) {
        if (attributes.get("response") instanceof Map<?, ?> response) {
            return new Profile("NAVER", response.get("id"),
                    response.get("nickname") instanceof String nickname ? nickname : null);
        }
        return new Profile("NAVER", null, null);
    }
}

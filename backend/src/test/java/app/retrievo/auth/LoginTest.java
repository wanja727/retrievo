package app.retrievo.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import app.retrievo.support.IntegrationTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** 카카오, Google, 네이버 로그인(OAuth2)과 세션, CSRF */
class LoginTest extends IntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    SocialUserService socialUsers;

    @Test
    void 카카오로_처음_로그인하면_사용자를_만들고_다시_로그인하면_같은_사용자다() {
        Map<String, Object> kakao = Map.of(
                "id", 4242L,
                "kakao_account", Map.of("profile", Map.of("nickname", "꺼내는사람")));

        RetrievoUser first = socialUsers.toUser("kakao", kakao);
        RetrievoUser again = socialUsers.toUser("kakao", kakao);

        assertThat(again.userId()).isEqualTo(first.userId());
        assertThat(jdbc.queryForObject("select nickname from users where id = ?", String.class, first.userId()))
                .isEqualTo("꺼내는사람");
        assertThat(jdbc.queryForObject("""
                select count(*) from user_identity where provider = 'KAKAO' and provider_user_id = '4242'
                """, Integer.class)).isEqualTo(1);
    }

    @Test
    void 닉네임_동의를_하지_않았으면_기본_이름을_쓴다() {
        RetrievoUser user = socialUsers.toUser("kakao", Map.of("id", 7L));

        assertThat(jdbc.queryForObject("select nickname from users where id = ?", String.class, user.userId()))
                .isEqualTo(UserAccounts.DEFAULT_NICKNAME);
    }

    @Test
    void Google로_로그인하면_이름을_닉네임으로_쓴다() {
        Map<String, Object> google = Map.of("sub", "109876543210", "name", "김꺼냄", "picture", "https://example.com/p.png");

        RetrievoUser first = socialUsers.toUser("google", google);
        RetrievoUser again = socialUsers.toUser("google", google);

        assertThat(again.userId()).isEqualTo(first.userId());
        assertThat(jdbc.queryForObject("select nickname from users where id = ?", String.class, first.userId()))
                .isEqualTo("김꺼냄");
        assertThat(jdbc.queryForObject("""
                select count(*) from user_identity where provider = 'GOOGLE' and provider_user_id = '109876543210'
                """, Integer.class)).isEqualTo(1);
    }

    @Test
    void 네이버로_로그인하면_response_안의_id와_별명을_쓴다() {
        Map<String, Object> naver = Map.of(
                "resultcode", "00",
                "message", "success",
                "response", Map.of("id", "abcDEF123", "nickname", "다시묻기"));

        RetrievoUser first = socialUsers.toUser("naver", naver);
        RetrievoUser again = socialUsers.toUser("naver", naver);

        assertThat(again.userId()).isEqualTo(first.userId());
        assertThat(jdbc.queryForObject("select nickname from users where id = ?", String.class, first.userId()))
                .isEqualTo("다시묻기");
        assertThat(jdbc.queryForObject("""
                select count(*) from user_identity where provider = 'NAVER' and provider_user_id = 'abcDEF123'
                """, Integer.class)).isEqualTo(1);
    }

    @Test
    void 네이버_별명_동의를_하지_않았으면_기본_이름을_쓴다() {
        RetrievoUser user = socialUsers.toUser("naver", Map.of("response", Map.of("id", "noNick")));

        assertThat(jdbc.queryForObject("select nickname from users where id = ?", String.class, user.userId()))
                .isEqualTo(UserAccounts.DEFAULT_NICKNAME);
    }

    @Test
    void 같은_id라도_로그인한_곳이_다르면_다른_사용자다() {
        RetrievoUser kakao = socialUsers.toUser("kakao", Map.of("id", 555L));
        RetrievoUser google = socialUsers.toUser("google", Map.of("sub", "555"));
        RetrievoUser naver = socialUsers.toUser("naver", Map.of("response", Map.of("id", "555")));

        assertThat(java.util.Set.of(kakao.userId(), google.userId(), naver.userId())).hasSize(3);
    }

    @Test
    void 사용자_id가_없거나_모르는_로그인_수단이면_사용자를_만들지_않는다() {
        assertThatThrownBy(() -> socialUsers.toUser("naver", Map.of("resultcode", "024")))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> socialUsers.toUser("github", Map.of("id", 1)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 로그인한_세션의_사용자로_API를_쓴다() throws Exception {
        long userId = createUser("세션사용자");

        mvc.perform(get("/api/me").with(oauth2Login().oauth2User(new RetrievoUser(userId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value("세션사용자"));
    }

    @Test
    void 카카오_로그인은_프론트_주소로_돌아오는_redirect_uri로_시작한다() throws Exception {
        String location = mvc.perform(get("/oauth2/authorization/kakao"))
                .andExpect(status().is3xxRedirection())
                .andReturn().getResponse().getHeader("Location");

        assertThat(location).startsWith("https://kauth.kakao.com/oauth/authorize");
        assertThat(location).contains("redirect_uri=http://localhost:3000/login/oauth2/code/kakao");
    }

    @Test
    void Google_로그인은_이름만_받고_프론트_주소로_돌아온다() throws Exception {
        String location = mvc.perform(get("/oauth2/authorization/google"))
                .andExpect(status().is3xxRedirection())
                .andReturn().getResponse().getHeader("Location");

        assertThat(location).startsWith("https://accounts.google.com/o/oauth2/v2/auth");
        assertThat(location).contains("redirect_uri=http://localhost:3000/login/oauth2/code/google");
        assertThat(location).contains("scope=profile&");
    }

    @Test
    void 네이버_로그인은_프론트_주소로_돌아오는_redirect_uri로_시작한다() throws Exception {
        String location = mvc.perform(get("/oauth2/authorization/naver"))
                .andExpect(status().is3xxRedirection())
                .andReturn().getResponse().getHeader("Location");

        assertThat(location).startsWith("https://nid.naver.com/oauth2.0/authorize");
        assertThat(location).contains("redirect_uri=http://localhost:3000/login/oauth2/code/naver");
    }

    @Test
    void CSRF_토큰_없이_보낸_POST는_거부하고_쿠키로_토큰을_내려준다() throws Exception {
        long userId = createUser("csrf");

        mvc.perform(post("/api/submissions").with(oauth2Login().oauth2User(new RetrievoUser(userId)))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/lessons")).andExpect(cookie().exists("XSRF-TOKEN"));
    }

    @Test
    void 로그아웃하면_204() throws Exception {
        long userId = createUser("로그아웃");

        mvc.perform(post("/api/logout").with(oauth2Login().oauth2User(new RetrievoUser(userId))).with(csrf()))
                .andExpect(status().isNoContent());
    }
}

import { describe, expect, it } from "vitest";
import { countWord, highlight, inline, inlineCode, lessonPath, noteMark, PREDICT_SLOT } from "./lessonText";

describe("inline: 레슨 자료의 글", () => {
  it("굵게, 코드, 링크만 태그로 바꾸고 나머지 HTML은 글자 그대로 둔다", () => {
    expect(inline("**N+1** 문제와 `select <b>` <script>")).toBe(
      "<strong>N+1</strong> 문제와 <code>select &lt;b&gt;</code> &lt;script&gt;",
    );
  });

  it("코드 안의 *와 [는 표시로 읽지 않는다", () => {
    expect(inline("`a**b**[x](y)`")).toBe("<code>a**b**[x](y)</code>");
  });

  it("lesson:슬러그는 앱의 레슨 주소, link:이름은 자료의 links, 바깥 주소는 새 탭", () => {
    expect(inline("[트랜잭션](lesson:tx-basics)")).toBe('<a href="/lessons/tx-basics">트랜잭션</a>');
    expect(inline("[테스트](link:test)", { test: "https://github.com/x" })).toBe(
      '<a href="https://github.com/x" target="_blank" rel="noopener">테스트</a>',
    );
    expect(() => inline("[없음](link:nope)")).toThrow(/links에 'nope'/);
  });

  it("{{predict-result}}는 예측 결과 자리로 바꾼다", () => {
    expect(inline("결과: {{predict-result}}")).toBe(`결과: ${PREDICT_SLOT}`);
  });
});

describe("highlight: 코드 블록의 색", () => {
  it("키워드, 문자열, 어노테이션, 주석에 색을 준다", () => {
    expect(highlight('@Transactional\nselect "a" -- 주석')).toBe(
      '<span class="c-key c-anno">@Transactional</span>\n<span class="c-key">select</span> <span class="c-str">"a"</span> <span class="c-com">-- 주석</span>',
    );
  });

  it("주소의 //와 명령 옵션의 --는 주석으로 읽지 않는다", () => {
    const command = "URL=https://env.example.com java -jar shop.jar --spring.profiles.active=local";
    expect(highlight(command)).toBe(command);
    expect(highlight("docker run --rm alpine // 주석")).toBe('docker run --rm alpine <span class="c-com">// 주석</span>');
    expect(highlight("x = 1 --' AND pw")).toBe(`x = 1 <span class="c-com">--' AND pw</span>`);
  });

  it("[[강조]]는 형광펜으로 감싸고 안에도 색을 입힌다", () => {
    expect(highlight("[[new]] Team()")).toBe('<mark class="hl"><span class="c-key">new</span></mark> Team()');
  });

  it("⤶ 뒤의 줄바꿈은 좁은 화면에서만 보인다", () => {
    expect(highlight("update account⤶\n  set x")).toBe(
      '<span class="c-key">update</span> account<span class="sb-n">\n  </span><span class="sb-w"> </span><span class="c-key">set</span> x',
    );
  });

  it("끝의 줄바꿈 하나는 뺀다", () => {
    expect(highlight("a\n")).toBe("a");
  });
});

describe("그 밖의 글", () => {
  it("확인 문제의 글은 코드만 바꾼다", () => {
    expect(inlineCode("**굵게** `a<b`")).toBe("**굵게** <code>a&lt;b</code>");
  });

  it("코드 아래 설명의 표시", () => {
    expect(noteMark({ mark: "\"x\"", as: "str" })).toBe('<span class="c-str">"x"</span>');
    expect(noteMark({ mark: "<T>" })).toBe("&lt;T&gt;");
  });

  it("질문 수와 레슨 주소", () => {
    expect(countWord(4)).toBe("네");
    expect(countWord(9)).toBe("9");
    expect(lessonPath("jpa-n-plus-1")).toBe("/lessons/jpa-n-plus-1");
  });
});

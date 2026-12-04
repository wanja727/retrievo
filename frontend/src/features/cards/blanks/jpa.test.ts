import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { blanksOf, checkSpec, hintFor, parseBlankPoint, scriptOf, shownAnswer } from "../../../lib/blanks";
import { jpaBlanks } from "./jpa";

describe("JPA 빈칸 데이터", () => {
  const entries = Object.entries(jpaBlanks);

  it("모든 줄에 빈칸이 있고, 빈칸은 문장 끝 괄호 밖에만 있다", () => {
    for (const [key, points] of entries) {
      for (const marked of points) {
        const point = parseBlankPoint(marked);
        expect(blanksOf(point).length, `${key}: ${marked}`).toBeGreaterThan(0);
        expect(point.aside ?? "", key).not.toMatch(/[{}]/);
        // 표시를 다 읽었으면 남은 글에 중괄호가 없다
        expect(point.parts.filter((p) => typeof p === "string").join(""), key).not.toMatch(/[{}|]/);
      }
    }
  });

  it("받아 줄 답은 비어 있지 않고 힌트를 만들 수 있다", () => {
    for (const [key, points] of entries) {
      for (const b of points.flatMap((marked) => blanksOf(parseBlankPoint(marked)))) {
        expect(b.answers.every((a) => a.trim() !== ""), key).toBe(true);
        expect(hintFor(b, 1), key).toHaveLength([...shownAnswer(b)].length);
      }
    }
  });

  it("영문으로 적는 칸은 한글 표기도 받는다 (Hibernate와 하이버네이트)", () => {
    for (const [key, points] of entries) {
      for (const b of points.flatMap((marked) => blanksOf(parseBlankPoint(marked)))) {
        if (scriptOf(b) !== "en") continue;
        expect(b.answers.some((a) => /[가-힣]/.test(a)), `${key}: ${shownAnswer(b)}`).toBe(true);
      }
    }
  });

  it("줄이 기준에 맞는다: 짧고, 줄마다 빈칸이 있고, 답이 다른 줄에 보이지 않는다", () => {
    for (const [key, lines] of entries) expect(checkSpec(lines), key).toEqual([]);
  });

  // 옆에 dev-lessons 저장소가 있을 때만 확인한다 (CI와 Vercel에는 없다). 없어진 질문과, 질문 글에 답이 보이는 빈칸을 올리기 전에 알려 준다
  const questions = path.resolve(process.cwd(), "../../dev-lessons/content/questions");
  it.skipIf(!existsSync(questions))("질문이 dev-lessons에 있고, 질문 글에 답이 보이지 않는다", () => {
    const texts = new Map<string, string>();
    for (const name of readdirSync(questions).filter((n) => n.endsWith(".yaml"))) {
      const file = parse(readFileSync(path.join(questions, name), "utf8")) as {
        lesson: { key: string };
        coreQuestions?: { key: string; text: string; points?: string[] }[];
      };
      // 포인트를 적지 않은 질문은 카드로 나오지 않는다
      for (const q of file.coreQuestions ?? []) if (q.points?.length) texts.set(`${file.lesson.key}/${q.key}`, q.text);
    }
    for (const [key, lines] of entries) {
      expect(texts.has(key), key).toBe(true);
      expect(checkSpec(lines, texts.get(key)), key).toEqual([]);
    }
  });
});

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { blankPoints, blanksOf, hintFor, parseBlankPoint, plainOf, scriptOf, shownAnswer } from "../../../lib/blanks";
import { jpaBlanks } from "./jpa";

describe("JPA 빈칸 데이터", () => {
  const entries = Object.entries(jpaBlanks);

  it("모든 포인트에 빈칸이 있고, 빈칸은 문장 끝 괄호 밖에만 있다", () => {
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

  // 옆에 dev-lessons 저장소가 있을 때만 확인한다 (CI와 Vercel에는 없다). 포인트가 고쳐져 어긋난 질문을 올리기 전에 알려 준다
  const questions = path.resolve(process.cwd(), "../../dev-lessons/content/questions");
  it.skipIf(!existsSync(questions))("문장이 dev-lessons의 포인트와 같다", () => {
    const points = new Map<string, string[]>();
    for (const name of readdirSync(questions).filter((n) => n.endsWith(".yaml"))) {
      const file = parse(readFileSync(path.join(questions, name), "utf8")) as {
        lesson: { key: string };
        coreQuestions?: { key: string; points?: string[] }[];
      };
      for (const q of file.coreQuestions ?? []) points.set(`${file.lesson.key}/${q.key}`, q.points ?? []);
    }
    for (const [key, marked] of entries) {
      expect(marked.map(plainOf), key).toEqual(points.get(key));
      const [lessonKey, anchor] = key.split("/");
      expect(blankPoints({ lessonKey, anchor, points: points.get(key) ?? [] }, jpaBlanks), key).not.toBeNull();
    }
  });
});

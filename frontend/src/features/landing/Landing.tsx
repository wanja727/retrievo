import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRightIcon, CheckIcon, LockIcon } from "@/components/ui/icons";
import { LogoMark } from "@/components/ui/LogoMark";
import { UnitIcon } from "@/features/lessons/UnitIcon";
import { PRINCIPLES } from "@/features/me/MethodScreen";
import { lessonPath } from "@/lib/lessonText";
import { COMPARISON, TIMELINE, type Faq, type LandingFacts } from "./content";
import { StartLink } from "./StartLink";
import { TryCard, type TryQuestion } from "./TryCard";

/*
 * 서비스 소개 화면. 로그인하지 않고 첫 화면(/)에 온 사람과 검색엔진이 읽는다 (2026-12-14, 후보 그림 셋에서 사용자가 고름).
 *
 * - 첫머리에서 문제 하나를 바로 풀게 한다 (TryCard). "답을 내야 해설이 열린다"를 설명하지 않고 겪게 한다
 * - 그 아래는 긴 글이다: 왜 만들었는지, 인출 연습과 간격 반복이 무엇인지, 기능, 레슨 목록, 자주 묻는 질문.
 *   검색으로 오는 사람은 이 글의 낱말로 찾아온다. 줄이려고 접거나 빼지 않는다
 * - 앱 화면의 틀(.app-frame, 폰 폭)을 쓰지 않는다. 처음 오는 사람은 PC가 많고 긴 글을 읽는 화면이라, 폭을 넓게 쓰는 틀(.landing)을 따로 둔다.
 *   색, 선, 모서리, 버튼은 앱과 같은 토큰을 쓴다 (docs/design.md "소개 화면")
 * - 숫자와 레슨 목록은 레슨 자료에서 넘겨받는다 (app/page.tsx). 여기에 적어 두지 않는다
 * - 서버 컴포넌트다. 브라우저에서 움직이는 것은 TryCard와 StartLink뿐이다
 */

export interface LandingUnit {
  unit: string;
  lessons: { slug: string; title: string; question: string }[];
}

interface Props {
  facts: LandingFacts;
  units: LandingUnit[];
  termCount: number;
  faqs: Faq[];
  /** 첫머리의 문제. 레슨 자료에서 찾지 못하면 null이고, 그때는 문제 없이 그린다 */
  tryQuestion: TryQuestion | null;
}

const SOURCE = "https://github.com/wanja727/retrievo";
const CONTENT_SOURCE = "https://github.com/wanja727/dev-lessons";

const NAV = [
  { href: "#why", label: "만든 이유" },
  { href: "#principle", label: "학습 원리" },
  { href: "#lessons", label: "레슨" },
  { href: "#faq", label: "자주 묻는 질문" },
];

const primaryButton =
  "btn-primary flex items-center justify-center gap-1.5 rounded-full font-semibold text-white transition-[background-color,scale] duration-150 active:scale-[0.98] motion-reduce:active:scale-100";
const quietButton =
  "tile flex items-center justify-center gap-1.5 rounded-full font-semibold text-ink transition-colors duration-150 hover:bg-surface active:bg-surface";

export function Landing({ facts, units, termCount, faqs, tryQuestion }: Props) {
  const half = Math.ceil(units.length / 2);
  // 아직 열지 않은 기능(면접 대비)에 딸린 원칙은 뺀다
  const principles = PRINCIPLES.filter((p) => !p.planned);
  return (
    <div className="landing">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="landing-wrap flex h-14 items-center gap-2 lg:h-16">
          <Link href="/" className="flex h-11 items-center gap-2.5 text-[17px] font-semibold tracking-[-0.3px]">
            <LogoMark className="h-7 rounded-lg" />
            Retrievo
          </Link>
          <nav aria-label="소개 화면 메뉴" className="ml-auto hidden items-center md:flex">
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="flex h-11 items-center rounded-xl px-3 text-[15px] font-medium text-sub transition-colors hover:bg-surface"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <StartLink place="landing_top" className={`${primaryButton} ml-auto h-11 px-5 text-[15px] md:ml-3`}>
            시작하기
          </StartLink>
        </div>
      </header>

      <main>
        {/* 첫머리: 문구와 바로 푸는 문제 */}
        <section className="landing-wrap grid grid-cols-[minmax(0,1fr)] gap-10 pt-12 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:items-center lg:gap-14 lg:pt-20 lg:pb-20">
          <div>
            <h1 className="text-[38px] leading-[1.22] font-semibold tracking-[-1.2px] sm:text-[46px] lg:text-[54px] lg:tracking-[-1.6px]">
              <span className="mb-3 block text-[14px] leading-normal font-semibold tracking-normal text-accent-ink lg:text-[15px]">
                자바와 스프링 백엔드 면접 대비
              </span>
              읽지 말고,
              <br />
              <span className="text-accent-ink">먼저 꺼내 보세요</span>
            </h1>
            <p className="mt-5 max-w-[520px] text-[17px] leading-[1.75] text-sub">
              Retrievo(리트리보)는 답을 먼저 떠올리게 하고, 잊을 때쯤 다시 묻는 개발자 면접 학습 앱이에요. 읽고 고개를
              끄덕인 개념이 면접에서 말로 나오게 해요.
            </p>
            <div className="mt-7 flex flex-col gap-2 sm:flex-row">
              <StartLink place="landing_hero" className={`${primaryButton} h-14 px-7 text-[17px]`}>
                무료로 시작하기
              </StartLink>
              <Link href="/lessons" className={`${quietButton} h-14 px-7 text-[17px]`}>
                레슨 {facts.lessonCount}개 둘러보기
              </Link>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-soft">
              모든 기능이 무료예요. 레슨 읽기와 문제 풀이는 로그인하지 않아도 돼요.
            </p>
          </div>
          {tryQuestion && (
            <div className="hero min-w-0 p-3 sm:p-5">
              <TryCard question={tryQuestion} />
            </div>
          )}
        </section>

        {/* 같은 질문을 다시 묻는 흐름 */}
        <section aria-labelledby="flow-title" className="border-t border-line">
          <div className="landing-wrap py-12 lg:py-14">
            <h2 id="flow-title" className="text-[20px] font-semibold tracking-[-0.4px]">
              한 번 배운 질문은 이렇게 다시 물어요
            </h2>
            <ol className="mt-7 grid gap-5 lg:grid-cols-6 lg:gap-4">
              {TIMELINE.map((step, i) => {
                const last = i === TIMELINE.length - 1;
                return (
                  <li key={step.when} className="relative flex gap-4 lg:flex-col lg:gap-3">
                    {/* 다음 점까지 잇는 선. 좁은 화면에서는 세로, 넓은 화면에서는 가로다 */}
                    {!last && (
                      <span
                        aria-hidden="true"
                        className="absolute top-[18px] -bottom-6 left-[6.5px] w-px bg-accent-line lg:top-[6.5px] lg:-right-4 lg:bottom-auto lg:left-3.5 lg:h-px lg:w-auto"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative mt-1 size-3.5 shrink-0 rounded-full border-2 border-accent lg:mt-0 ${last ? "bg-accent" : "bg-white"}`}
                    />
                    <div>
                      <div className={`text-[15px] font-semibold ${last ? "text-accent-ink" : ""}`}>{step.when}</div>
                      <p className="mt-0.5 text-[14px] leading-relaxed text-sub">{step.what}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* 만든 이유 */}
        <Band id="why" eyebrow="만든 이유" title="면접 개념은 왜 읽어도 남지 않을까요">
          <Prose>
            <p>
              요즘은 모르는 것을 AI에게 물으면 몇 초 만에 잘 정리된 답이 나와요. 읽으면 이해가 되고, 이해가 되면 아는
              것처럼 느껴져요. 그런데 며칠 뒤 면접에서 &quot;N+1 문제를 설명해 주세요&quot;라는 말을 들으면 첫 문장이
              나오지 않아요.
            </p>
            <p>
              면접은 보고 고르는 시험이 아니라 떠올려서 말하는 시험이에요. 읽을 때 쓰는 힘과 떠올릴 때 쓰는 힘은
              달라서, 읽기만 한 개념은 알아볼 수는 있어도 꺼내지는 못해요. 쉽게 얻은 답이 쉽게 잊히는 것도 같은
              이유예요. 떠올리려고 애쓴 적이 없기 때문이에요.
            </p>
            <p>
              고등학생 천 명 가까이가 참여한 수학 수업 실험이 있어요. 일반적인 AI 챗봇을 자유롭게 쓰며 연습한 학생들은,
              AI 없이 본 시험에서 AI를 쓰지 않고 연습한 학생들보다 점수가 17% 낮았어요. 답 대신 힌트를 주도록 만든 AI를
              쓴 학생들에게서는 이런 차이가 거의 없었어요 (
              <Cite href="https://doi.org/10.1073/pnas.2422633122">Bastani 외, 2025</Cite>). AI가 공부에 나쁘다는
              뜻이 아니에요. 답을 바로 받으면 스스로 떠올릴 기회가 사라진다는 뜻이에요.
            </p>
            <p>
              Retrievo는 그 기회를 되돌려 놓으려고 만들었어요. 원칙은 하나예요. 답을 쉽게 주지 않아요. 내 답을 먼저
              내야 해설이 열리고, 며칠 뒤에 같은 질문을 다시 받아요.
            </p>
          </Prose>

          {/* 이름과 로고의 뜻. 로고는 상징으로만 쓰고(components/ui/LogoMark.tsx) 이 화면에서도 여기 한 곳에만 크게 둔다 */}
          <div className="card mt-10 flex max-w-[680px] flex-col gap-4 p-5 sm:flex-row sm:gap-5 lg:p-6">
            <LogoMark className="h-14 shrink-0 self-start rounded-2xl" />
            <div>
              <h3 className="text-[18px] leading-normal font-semibold tracking-[-0.3px]">
                이름은 인출에서, 마스코트는 리트리버에서 왔어요
              </h3>
              <p className="mt-2 text-[15px] leading-[1.8] text-sub">
                Retrievo(리트리보)라는 이름은 인출 효과의 &quot;인출&quot;을 뜻하는 영어 retrieval에서 왔어요. 인출은
                머릿속에 넣어 둔 것을 다시 꺼내는 일이에요. 마스코트는 이름이 닮은 개, 리트리버예요. 공을 던지면 달려가
                물어 오는 리트리버처럼, 배운 내용을 기억 속에서 꺼내 오는 서비스가 되려고 해요. 그래서 로고의 리트리버는
                공 대신 배운 내용이 적힌 카드를 물고 있어요.
              </p>
            </div>
          </div>

          <h3 className="mt-12 text-[20px] font-semibold tracking-[-0.4px]">AI에게 물어서 공부할 때와 다른 점</h3>
          <div className="mt-5 overflow-hidden rounded-[20px] border border-line">
            <table className="w-full border-collapse text-left text-[15px] leading-relaxed">
              <thead>
                <tr className="bg-surface text-[13px] text-sub">
                  <th scope="col" className="hidden w-[18%] px-5 py-3 font-semibold sm:table-cell">
                    <span className="sr-only">비교하는 것</span>
                  </th>
                  <th scope="col" className="w-1/2 px-4 py-3 font-semibold sm:w-[41%] sm:px-5">
                    AI에게 물어서 공부할 때
                  </th>
                  <th scope="col" className="w-1/2 px-4 py-3 font-semibold text-accent-ink sm:w-[41%] sm:px-5">
                    Retrievo
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row.topic} className="border-t border-line align-top">
                    <th scope="row" className="hidden px-5 py-4 text-[14px] font-semibold text-sub sm:table-cell">
                      {row.topic}
                    </th>
                    <td className="px-4 py-4 text-sub sm:px-5">
                      <span className="mb-1 block text-[13px] font-semibold text-soft sm:hidden">{row.topic}</span>
                      {row.ai}
                    </td>
                    <td className="bg-accent-soft px-4 py-4 font-medium sm:px-5">
                      <span className="mb-1 block text-[13px] font-semibold text-accent-ink sm:hidden" aria-hidden="true">
                        &nbsp;
                      </span>
                      {row.retrievo}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-[680px] text-[14px] leading-relaxed text-soft">
            AI를 쓰지 말자는 것이 아니에요. AI에게 물어 이해한 내용을 Retrievo에서 꺼내 보며 기억에 남기는 식으로 함께
            쓰면 좋아요.
          </p>
        </Band>

        {/* 학습 원리 */}
        <Band id="principle" eyebrow="학습 원리" title="인출 연습과 간격 반복, 두 가지로 기억에 남겨요">
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <h3 className="text-[20px] font-semibold tracking-[-0.4px]">인출 연습이란</h3>
              <Prose className="mt-3">
                <p>
                  인출 연습(retrieval practice)은 배운 내용을 다시 읽는 대신, 보지 않고 떠올려 보는 공부법이에요. 시험을
                  보는 것만으로 기억이 좋아진다고 해서 시험 효과(testing effect)라고도 불러요.
                </p>
                <p>
                  떠올리는 일은 읽는 것보다 힘들어요. 그 수고가 기억을 오래가게 해요. 교실에서 한 연구 222편을 모아 본
                  메타분석에서, 배운 내용으로 퀴즈를 본 학생들의 성적이 보지 않은 학생들보다 높았어요 (
                  <Cite href="https://doi.org/10.1037/bul0000309">Yang 외, 2021</Cite>, 효과 크기 g = 0.499).
                </p>
                <p>
                  Retrievo에서는 레슨을 시작할 때 결과를 먼저 예측하고, 문제는 답을 낸 뒤에만 해설을 보고, 복습에서는
                  핵심 낱말을 직접 적어요. 모두 꺼내 보는 연습이에요.
                </p>
              </Prose>
            </div>
            <div>
              <h3 className="text-[20px] font-semibold tracking-[-0.4px]">간격 반복이란</h3>
              <Prose className="mt-3">
                <p>
                  간격 반복(spaced repetition)은 한자리에서 몰아서 되풀이하지 않고, 시간을 두고 다시 보는 방법이에요.
                  기억은 배운 직후에 가장 빨리 흐려져요. 흔히 망각 곡선이라고 부르는 모양이에요.
                </p>
                <p>
                  조금 잊었을 때 다시 꺼내면 처음보다 오래 남아요. 그래서 Retrievo는 배운 질문을 1일, 3일, 7일, 18일
                  뒤에 다시 물어요. 놓치면 다음 날 다시 묻고, 네 번을 모두 통과하면 졸업이에요.
                </p>
                <p>
                  얼마나 오래 기억하려는지에 따라 알맞은 간격이 달라진다는 연구가 있어요 (Cepeda 외, 2008). 1일, 3일,
                  7일, 18일이라는 날짜는 Retrievo가 정한 값이고, 연구가 뒷받침하는 것은 여러 번 다시 확인하는 것과
                  간격을 두는 것까지예요.
                </p>
              </Prose>
            </div>
          </div>

          <ForgettingCurve />

          <h3 className="mt-14 text-[20px] font-semibold tracking-[-0.4px]">
            Retrievo가 지키는 원칙 {principles.length}가지
          </h3>
          <ol className="mt-5 grid gap-2 lg:grid-cols-2">
            {principles.map((p, i) => (
              <li key={p.title} className="card flex gap-3.5 px-5 py-4">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[16px] font-semibold tracking-[-0.2px]">{p.title}</h4>
                  <p className="mt-1 text-[15px] leading-relaxed text-sub">{p.text}</p>
                  <p className="mt-2 text-[13px] text-soft">{p.source}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-5 max-w-[680px] text-[14px] leading-relaxed text-soft">
            논문은 초록과 2차 요약으로 확인했고 원문 전체를 읽지는 않았어요. 실험 대부분은 단어나 문장처럼 짧은 학습
            자료로 한 것이라, 개발 개념처럼 복잡한 내용에서는 효과가 작을 수 있어요. 모두에게 같은 만큼의 효과를
            약속하지는 않아요.{" "}
            <Link href="/me/method" className="font-medium text-accent-ink underline underline-offset-2">
              기억을 관리하는 방법 자세히 보기
            </Link>
          </p>
        </Band>

        {/* 기능 */}
        <Band id="features" eyebrow="기능" title="Retrievo로 공부하는 하루">
          <div className="grid gap-3 md:grid-cols-2">
            <Feature
              title="레슨: 답을 먼저 내야 해설이 열려요"
              art={
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <span className="tile flex h-10 flex-1 items-center rounded-xl px-3 text-[14px] text-sub">1번</span>
                    <span className="flex h-10 flex-1 items-center rounded-xl border border-accent bg-accent/15 px-3 text-[14px] font-semibold text-accent-ink">
                      11번
                    </span>
                  </div>
                  <div className="flex h-10 items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 text-[14px] text-soft">
                    <LockIcon size={16} />
                    해설은 답을 낸 뒤에 열려요
                  </div>
                </div>
              }
            >
              레슨은 질문 몇 개에 스스로 답할 수 있게 짜여 있어요. 시작할 때 결과를 먼저 예측하고, 다 읽으면 핵심
              질문마다 문제를 하나씩 풀어요. 문제는 객관식, OX, 코드 결과 예측, 버그가 있는 줄 고르기 네 가지예요.
              틀린 문제는 다른 문제를 푼 뒤 맞힐 때까지 다시 물어요.
            </Feature>

            <Feature
              title="매일 복습: 핵심 낱말을 직접 적어요"
              art={
                <div className="flex flex-col gap-2.5 text-[14px] leading-relaxed">
                  <p>
                    목록 쿼리 1번 뒤에 쿼리가{" "}
                    <span className="inline-flex items-center gap-1 rounded-lg border border-ok bg-ok-soft px-2 py-0.5 font-semibold text-ok-ink">
                      N번
                      <CheckIcon size={13} />
                    </span>{" "}
                    더 나가요
                  </p>
                  <p>
                    연관 데이터는{" "}
                    <span className="inline-block rounded-lg border border-line-strong bg-white px-2 py-0.5 tracking-[2px] text-faint">
                      ㅈㅇ ㄹㄷ
                    </span>{" "}
                    이라 쓸 때 조회해요
                  </p>
                </div>
              }
            >
              복습할 때가 된 질문은 답 문장의 빈칸에 핵심 낱말을 직접 적어서 확인해요. 다 답한 뒤에는 새로운 문제로 다른
              상황에도 써 볼 수 있어요.
              막히면 초성, 첫 글자, 정답 순서로 힌트를 볼 수 있어요. 판정은 정해 둔 답과 견주기 때문에 바로 끝나고 늘
              같아요.
            </Feature>

            <Feature
              title="카드 복습: 질문만 보고 떠올린 뒤 뒤집어요"
              art={
                <div className="relative mx-auto h-[92px] w-full max-w-[260px]">
                  <span className="absolute inset-x-4 top-3 bottom-0 rounded-2xl border border-line bg-white" />
                  <span className="absolute inset-x-2 top-1.5 bottom-1.5 rounded-2xl border border-line bg-white" />
                  <span className="absolute inset-x-0 top-0 bottom-3 flex flex-col justify-center rounded-2xl border border-line-strong bg-white px-4">
                    <span className="text-[14px] font-semibold">N+1 문제는 왜 생기나요?</span>
                    <span className="mt-1 text-[13px] text-soft">떠올린 뒤 눌러서 뒤집기</span>
                  </span>
                </div>
              }
            >
              면접 전날이나 이동 중에는 배운 질문을 카드 더미처럼 넘겨 봐요. 앞면에는 질문만 있고, 답을 떠올린 뒤 눌러야
              뒷면이 보여요. 헷갈린 카드는 책갈피처럼 표시해 두고 나중에 모아 볼 수 있어요.
            </Feature>

            <Feature
              title="면접 대비: 말로 답하면 포인트별로 짚어 줘요"
              soon
              art={
                <ul className="flex flex-col gap-2 text-[14px]">
                  <li className="flex items-center gap-2">
                    <span className="shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-[12px] font-semibold text-ok-ink">
                      말했어요
                    </span>
                    쿼리가 N번 더 나간다
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="shrink-0 rounded-full bg-wrong-soft px-2 py-0.5 text-[12px] font-semibold text-wrong-ink">
                      빠졌어요
                    </span>
                    fetch join으로 한 번에 가져온다
                  </li>
                </ul>
              }
            >
              배운 질문에 면접처럼 말이나 글로 답하면, 핵심 포인트마다 말했는지 빠졌는지를 짚어 주는 기능을 준비하고
              있어요. 완성도를 더 높인 뒤에 열 예정이에요.
            </Feature>
          </div>

          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Small title="기록">학습한 날의 달력, 간격별 통과율로 그린 내 기억 곡선, 과정별 기억률을 보여 줘요.</Small>
            <Small title="복습 알림">복습할 질문이 있고 아직 하지 않은 날에만, 고른 시각에 하루 한 번 알려요.</Small>
            <Small title="찾아보기">
              레슨에 나온 용어 카드 {termCount}장을 낱말이나 문장으로 검색해요.
            </Small>
            <Small title="폰과 PC">폰에서는 홈 화면에 추가해 앱처럼 쓰고, PC에서는 키보드로 문제를 풀어요.</Small>
          </ul>
        </Band>

        {/* 차별점 */}
        <Band id="different" eyebrow="다른 점" title="질문 모음을 읽는 공부와 무엇이 다른가요">
          <div className="grid gap-3 lg:grid-cols-3">
            <Point title="돌려 보고 확인한 내용">
              레슨에 나오는 코드의 출력과 쿼리 수는 짐작이 아니라 실제로 돌려서 받은 값이에요. 그 코드를 테스트로 남겨
              두고 내용을 고칠 때마다 다시 돌려요. 그럴듯하게 틀린 설명을 외우게 될 걱정을 줄였어요.
            </Point>
            <Point title="코드로 묻는 문제">
              개념을 설명하는 문장을 고르는 문제만 있지 않아요. 이 코드는 쿼리를 몇 번 보내는지, 트랜잭션이 걸리지
              않는 줄은 어디인지처럼 코드를 읽고 판단해야 하는 문제가 함께 나와요.
            </Point>
            <Point title="느낌이 아니라 답으로 확인">
              기억났는지를 스스로 매기면 실제보다 후해지기 쉬워요. 복습 일정은 정해진 답과 견주는 빈칸 채우기로만
              움직여요. 며칠 뒤에도 정말 꺼낼 수 있는지를 봐요.
            </Point>
          </div>
        </Band>

        {/* 과정과 레슨 목록 */}
        <Band
          id="lessons"
          eyebrow="레슨"
          title={`과정 ${units.length}개, 면접 질문 레슨 ${facts.lessonCount}개`}
          lead="레슨마다 면접에서 묻는 질문 하나와 모범 답이 있어요. 모두 로그인 없이 읽을 수 있어요."
        >
          {/* 넓은 화면에서는 두 줄로 나눈다. 한 과정을 펼쳐도 옆 줄의 자리가 밀리지 않게 줄마다 따로 쌓는다 */}
          <div className="grid gap-2 lg:grid-cols-2 lg:items-start">
            {[units.slice(0, half), units.slice(half)].map((column, c) => (
              <div key={c} className="flex flex-col gap-2">
                {column.map((u, i) => (
                  <UnitLessons key={u.unit} unit={u} open={c === 0 && i === 0} />
                ))}
              </div>
            ))}
          </div>
        </Band>

        {/* 요금 */}
        <Band id="pricing" eyebrow="요금" title="모든 기능이 무료예요">
          <Prose>
            <p>
              레슨 읽기와 문제 풀이, 매일 복습, 카드 복습, 기록까지 모든 기능을 무료로 써요. 레슨 읽기와 배운 날의 문제
              풀이는 로그인하지 않아도 할 수 있어요.
            </p>
          </Prose>
        </Band>

        {/* 자주 묻는 질문 */}
        <Band id="faq" eyebrow="자주 묻는 질문" title="궁금한 점을 모았어요">
          <div className="max-w-[760px] overflow-hidden rounded-[20px] border border-line">
            {faqs.map((f, i) => (
              <details key={f.q} open={i === 0} className="group border-b border-line last:border-b-0">
                <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
                  <h3 className="min-w-0 flex-1 text-[16px] leading-normal font-semibold tracking-[-0.2px]">{f.q}</h3>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="shrink-0 text-soft transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </summary>
                <p className="px-5 pb-5 text-[15px] leading-[1.8] text-sub">{f.a}</p>
              </details>
            ))}
          </div>
        </Band>

        {/* 마무리 */}
        <section className="landing-wrap pb-16 lg:pb-24">
          <div className="hero flex flex-col items-center px-6 py-12 text-center lg:py-16">
            <h2 className="text-[28px] leading-[1.3] font-semibold tracking-[-0.8px] lg:text-[36px]">
              오늘 질문 하나만
              <br />
              꺼내 보세요
            </h2>
            <p className="mt-3 max-w-[440px] text-[16px] leading-relaxed text-sub">
              레슨 하나를 읽고 문제를 풀면, 내일 같은 질문을 다시 물어 드려요.
            </p>
            <div className="mt-7 flex w-full max-w-[360px] flex-col gap-2 sm:w-auto sm:max-w-none sm:flex-row">
              <StartLink place="landing_bottom" className={`${primaryButton} h-14 px-7 text-[17px] whitespace-nowrap`}>
                무료로 시작하기
              </StartLink>
              <Link href="/try" className={`${quietButton} h-14 bg-white px-7 text-[17px] whitespace-nowrap`}>
                레슨 하나 풀어 보기
                <ArrowRightIcon />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="landing-wrap flex flex-col gap-5 py-9 text-[14px] text-sub lg:flex-row lg:items-center">
          <div className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
            <LogoMark className="h-6 rounded-md" />
            Retrievo
            <span className="font-normal text-soft">꺼낼수록 쌓이는 지식</span>
          </div>
          <nav aria-label="바닥글 메뉴" className="flex flex-wrap gap-x-5 gap-y-1 lg:ml-auto">
            <FootLink href="/lessons">레슨</FootLink>
            <FootLink href="/terms">찾아보기</FootLink>
            <FootLink href="/me/method">기억을 관리하는 방법</FootLink>
            <FootLink href="/legal/terms">이용약관</FootLink>
            <FootLink href="/legal/privacy">개인정보처리방침</FootLink>
            <FootLink href={CONTENT_SOURCE} external>
              레슨 원본
            </FootLink>
            <FootLink href={SOURCE} external>
              GitHub
            </FootLink>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** 글이 든 구역 하나. 머리줄의 메뉴가 id로 온다. 붙어 있는 머리줄에 제목이 가리지 않게 위를 띄운다 */
function Band({
  id,
  eyebrow,
  title,
  lead,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 border-t border-line">
      <div className="landing-wrap py-14 lg:py-20">
        <p className="text-[14px] font-semibold text-accent-ink">{eyebrow}</p>
        <h2
          id={`${id}-title`}
          className="mt-2 max-w-[720px] text-[28px] leading-[1.3] font-semibold tracking-[-0.8px] lg:text-[36px] lg:tracking-[-1px]"
        >
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-[680px] text-[16px] leading-[1.8] text-sub">{lead}</p>}
        <div className="mt-8 lg:mt-10">{children}</div>
      </div>
    </section>
  );
}

/** 과정 하나와 그 레슨들. 접혀 있어도 HTML에는 레슨이 모두 들어 있어 검색엔진이 읽는다 */
function UnitLessons({ unit: u, open }: { unit: LandingUnit; open: boolean }) {
  return (
    <details open={open} className="card group overflow-hidden">
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
          <UnitIcon unit={u.unit} />
        </span>
        <h3 className="min-w-0 flex-1 text-[16px] font-semibold tracking-[-0.2px]">
          {u.unit} 면접 질문
          <span className="ml-2 text-[13px] font-medium text-soft">레슨 {u.lessons.length}개</span>
        </h3>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 text-soft transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <ul className="border-t border-line">
        {u.lessons.map((l) => (
          <li key={l.slug} className="border-b border-line last:border-b-0">
            <Link href={lessonPath(l.slug)} className="block px-5 py-3 transition-colors hover:bg-surface active:bg-surface">
              <span className="block text-[15px] font-medium">{l.title}</span>
              <span className="mt-0.5 block text-[14px] leading-relaxed text-sub">{l.question}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** 읽는 글. 한 줄이 너무 길지 않게 폭을 잡는다 */
function Prose({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex max-w-[680px] flex-col gap-4 text-[16px] leading-[1.85] text-ink-2 ${className}`}>{children}</div>
  );
}

/** 근거 논문으로 가는 링크. 새 탭에서 연다 */
function Cite({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="font-medium text-accent-ink underline underline-offset-2">
      {children}
    </a>
  );
}

/**
 * 기능 하나: 위에 그 기능의 작은 그림, 아래에 설명. 그림은 화면을 흉내 낸 예시라 화면 낭독기에는 숨긴다.
 * soon은 아직 열지 않은 기능이다: 제목 위에 "추가 예정"을 붙인다
 */
function Feature({
  title,
  art,
  soon = false,
  children,
}: {
  title: string;
  art: ReactNode;
  soon?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="card flex flex-col p-5 lg:p-6">
      <div aria-hidden="true" className="flex min-h-[132px] flex-col justify-center rounded-2xl bg-surface p-4 select-none">
        {art}
      </div>
      {soon && (
        <p className="mt-5 -mb-3 self-start rounded-full bg-accent-soft px-2.5 py-0.5 text-[12px] font-semibold text-accent-ink">
          추가 예정
        </p>
      )}
      <h3 className="mt-5 text-[18px] leading-normal font-semibold tracking-[-0.3px]">{title}</h3>
      <p className="mt-2 text-[15px] leading-[1.8] text-sub">{children}</p>
    </article>
  );
}

function Small({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="card px-5 py-4">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-sub">{children}</p>
    </li>
  );
}

function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="card p-5 lg:p-6">
      <h3 className="text-[18px] font-semibold tracking-[-0.3px]">{title}</h3>
      <p className="mt-2 text-[15px] leading-[1.8] text-sub">{children}</p>
    </article>
  );
}

function FootLink({ href, external = false, children }: { href: string; external?: boolean; children: ReactNode }) {
  const cls = "flex h-9 items-center underline-offset-2 hover:underline";
  return external ? (
    <a href={href} target="_blank" rel="noopener" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

/* ---------- 기억 곡선 그림 ---------- */

const REVIEWS = [0, 1, 3, 7, 18];
/** 다시 꺼낼 때마다 흐려지는 속도가 느려진다는 것을 보이려고 정한 값. 잰 값이 아니다 */
const SLOWER = [2.2, 4, 8, 18, 45];
const LAST_DAY = 20;
/** 그림 안의 자리를 0에서 100 사이의 값으로. 위쪽은 점이 잘리지 않게 조금 띄운다 */
const px = (day: number) => (day / LAST_DAY) * 100;
const py = (kept: number) => 8 + (1 - kept) * 92;
const point = (day: number, kept: number) => `${px(day).toFixed(2)},${py(kept).toFixed(2)}`;

function curvePoints(): { plain: string; spaced: string } {
  const plain: string[] = [];
  for (let d = 0; d <= LAST_DAY; d += 0.25) plain.push(point(d, Math.exp(-d / SLOWER[0])));
  const spaced: string[] = [];
  REVIEWS.forEach((from, i) => {
    const to = REVIEWS[i + 1] ?? LAST_DAY;
    for (let d = from; d <= to; d += 0.25) spaced.push(point(d, Math.exp(-(d - from) / SLOWER[i])));
  });
  return { plain: plain.join(" "), spaced: spaced.join(" ") };
}

/**
 * 읽기만 했을 때와 간격을 두고 다시 꺼냈을 때를 견주는 그림. 개념을 보여 주는 그림이고 잰 값이 아니라고 아래에 밝힌다.
 * 색은 테마 색 하나만 쓴다: 다시 꺼낸 쪽이 라벤더, 읽기만 한 쪽은 회색 점선.
 * 선만 SVG로 그리고 화면 폭에 맞춰 늘인다. 글자와 점은 HTML로 얹어서 폰에서도 글자가 작아지지 않는다
 */
function ForgettingCurve() {
  const { plain, spaced } = curvePoints();
  return (
    <figure className="card mt-10 px-5 pt-5 pb-4 lg:px-8 lg:pt-7 lg:pb-6">
      <div
        role="img"
        aria-label="읽기만 했을 때는 기억이 며칠 만에 크게 줄고, 1일, 3일, 7일, 18일 뒤에 다시 꺼냈을 때는 꺼낼 때마다 회복되어 더 천천히 줄어드는 모양의 그림"
      >
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-sub">
          <li className="flex items-center gap-2 font-semibold text-accent-ink">
            <span className="h-[3px] w-5 rounded-full bg-accent" />
            간격을 두고 다시 꺼냈을 때
          </li>
          <li className="flex items-center gap-2">
            <span className="w-5 border-t-2 border-dashed border-faint" />
            읽기만 했을 때
          </li>
        </ul>
        <div className="relative mt-4 ml-1 h-[170px] border-b border-l border-line-strong lg:h-[230px]">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <polyline
              points={plain}
              fill="none"
              stroke="var(--color-faint)"
              strokeWidth="2"
              strokeDasharray="5 5"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={spaced}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {REVIEWS.map((day) => (
            <span
              key={day}
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-accent bg-white"
              style={{ left: `${px(day)}%`, top: `${py(1)}%` }}
            />
          ))}
        </div>
        {/* 배운 날(0일)의 글자는 1일과 겹쳐서 적지 않는다. 축의 왼쪽 끝이 배운 날이다 */}
        <div className="relative mt-2 ml-1 h-5 text-[12px] text-sub">
          {REVIEWS.slice(1).map((day) => (
            <span key={day} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${px(day)}%` }}>
              {day}일
            </span>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 text-[13px] leading-relaxed text-soft">
        배운 날부터 1일, 3일, 7일, 18일 뒤에 다시 꺼냈을 때를 그린 개념도예요. 실제로 잰 값이 아니에요. 내 기록으로
        그린 기억 곡선은 앱의 기록 화면에서 볼 수 있어요.
      </figcaption>
    </figure>
  );
}

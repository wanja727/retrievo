-- 핵심 질문의 빈칸 문장. 문제 파일의 coreQuestions[].blanks에서 가져온다 (docs/content-format.md "빈칸 문장").
-- 빈칸 채우기 카드의 줄이고, 뒤집는 카드의 뒷면에도 빈칸 없이 보인다. 채점용 포인트(points)와 따로 쓴다.
-- 지금까지는 JPA 과정의 줄만 프런트 코드에 있었다. 콘텐츠 저장소로 옮겨 모든 과정에 쓴다.
-- 칸 하나를 더하기만 한다. 이미 있는 줄은 null, 곧 빈칸 문장이 없는 질문(뒤집는 카드에 포인트를 보인다)이 된다.
-- blanks: 표시를 넣은 줄의 JSON 배열 (예: ["찍어 둔 {스냅샷|snapshot}과 지금 값을 비교해요"]). 포인트가 있는 질문에만 둔다
alter table core_question
    add column blanks jsonb,
    add constraint core_question_blanks_need_points check (blanks is null or points is not null);

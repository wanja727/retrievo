# Retrievo

개발 개념을 며칠 간격으로 다시 꺼내 보게 하는 학습 앱. 레슨과 문제는 콘텐츠 저장소 dev-lessons에서 가져온다.

- `backend/` Spring Boot 3.5, PostgreSQL, Flyway. Cloud Run에 배포한다
- `frontend/` Next.js. Vercel에 배포한다. 규칙은 `frontend/AGENTS.md`
- 문제 파일의 형식: `docs/content-format.md`. 배포: `docs/deploy.md`
- 학습자가 채점 판정을 바로잡은 기록을 꺼내 보는 법: `docs/point-overrides.md`
- 앱을 연 날의 기록(운영 지표로만 쓴다)을 꺼내 보는 법: `docs/visit-log.md`
- 출시 계획, 이미 정한 것과 그 이유, 남은 일: `docs/roadmap.md`. 요금제, 결제, 플랫폼, 인프라, 학습 기능 방향을 바꾸기 전에 먼저 읽는다. Play 결제 설정은 `docs/play-billing.md`
- 화면을 만들거나 고칠 때는 `docs/design.md`의 디자인 규칙을 따른다. 디자인 스킬의 권고와 부딪히면 이 문서가 이긴다

## 올리는 방식

혼자 개발하는 저장소다. PR과 머지를 기다리는 시간을 없애려고 2026-11-24부터 main 하나로 관리한다.

- 끝난 변경은 main에 바로 커밋하고 push한다. PR과 이슈를 거치지 않는다
- push하면 CI가 검사하고, 통과해야 배포된다. push한 뒤 실행 결과를 확인하고, 실패하면 바로 고쳐 다시 올린다
- 커밋 메시지에 무엇을 왜 바꿨는지 적는다. PR 본문이 하던 일이다
- 올리기 전에 로컬에서 돌릴 수 있는 검사를 돌린다: 백엔드는 `backend`에서 `./gradlew test`, 프런트는 `frontend`에서 `pnpm typecheck`, `pnpm test`, `pnpm lint`
- PR을 쓰는 경우: 되돌리기 어려운 변경이다. DB의 칸을 바꾸는 것, 틀이나 형식을 크게 고치는 것. 이때는 사용자에게 먼저 말하고, 머지는 사용자가 말했을 때 한다
- 이슈는 큰 일(과정 하나, 기능 하나)마다 하나만 만든다
- 여러 세션이 같은 폴더에서 동시에 일하면 서로의 작업이 섞인다. 그때는 세션마다 워크트리를 쓴다
- 백엔드 배포는 테스트가 통과해야 시작한다. 프런트는 Vercel이 push마다 빌드해 배포하고, 단위 테스트의 결과를 기다리지 않는다. 그래서 프런트는 올리기 전에 로컬 검사를 꼭 돌린다

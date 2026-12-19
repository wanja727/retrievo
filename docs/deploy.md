# 운영 배포

요청이 없을 때 비용이 0원에 가깝게 되도록 만든 구성이다.

```
브라우저 ──> Vercel (프론트, Next.js)
               │  /api/**, /oauth2/**, /login/oauth2/** 는 그대로 넘긴다 (브라우저에는 한 도메인)
               ▼
            Cloud Run 서울 (백엔드 retrievo-api, 요청 없으면 0대, 최대 1대)
               │  커넥션 풀러(세션 모드)
               ▼
            Supabase 서울 (Postgres, retrievo 스키마)
```

- **배포 흐름:** main에 백엔드 변경이 들어가면 GitHub Actions(`backend.yml`)가 테스트를 돌린 뒤 배포한다.
  - dev-lessons의 문제 파일을 이미지에 넣는다.
  - Artifact Registry에 이미지를 올린다.
  - Cloud Run에 배포한다.
- **문제 가져오기:** 서버가 시작할 때 문제 파일을 가져온다. 바뀌지 않은 문제는 그대로 둔다. 문제 파일과 서버 빌드가 지난번과 같으면 통째로 건너뛴다(`content_import_state`). 그래서 배포 뒤 첫 시작만 오래 걸리고, 0대에서 다시 켜질 때는 빠르다.
- **콜드 스타트:** 이미지를 만들 때 CDS 파일(`app.jsa`)을 만든다. 로컬(CPU 1개, 512MB)에서 시작 시간이 16.9초에서 약 4초로 줄었다(2026-11-27).
- **깨워 두기:** Cloud Scheduler 작업 `retrievo-keep-warm`(서울, 무료 3개 안)이 하루 종일 10분마다 `/api/lessons`를 부른다. 쉬는 서버가 0대로 내려가는 일이 드물어진다. 보장은 아니다: Cloud Run은 쉬는 서버를 15분쯤 두다가 내리는데 더 일찍 내릴 수도 있고, 배포 직후의 첫 요청은 새로 켜진다. 2026-12-03에 6:00~23:50에서 24시간으로 넓혔다(호출이 하루 108번에서 144번으로, 요금은 그대로 0원). 프론트도 페이지를 열 때 `/api/me`를 하나 먼저 보내 깨운다(`frontend/src/app/layout.tsx`). GitHub Actions 예약 실행으로 먼저 해 봤지만 한 번도 돌지 않아서(2026-11-27, 같은 보고가 GitHub 커뮤니티에 여럿 있다) 옮겼다.
- **GitHub 인증:** 키 파일 없이 Workload Identity Federation으로 한다. 이 저장소의 main 브랜치에서만 배포할 수 있다.
- **비밀값:** DB 비밀번호와 카카오, Google, 네이버의 Client Secret은 Secret Manager에 둔다. 나머지 설정은 GitHub 저장소 변수로 둔다.

처음 한 번은 아래 순서대로 설정한다. 계정을 만들고 비밀값을 넣는 일은 사람이 직접 한다.

## 1. Supabase (DB)

1. **프로젝트 만들기:** [supabase.com](https://supabase.com)에서 New project를 만든다.
   - Region: **Northeast Asia (Seoul)**
   - Database password는 따로 저장해 둔다. 3단계 Secret Manager에 넣는다.
   - Data API는 켜 두되, 테이블이 없는 빈 스키마 `api` 하나만 노출한다.
     - 이 앱은 Supabase API를 쓰지 않고, 백엔드가 DB에 직접 접속한다. 앱 테이블은 노출하지 않는 `retrievo` 스키마에 있다.
     - Data API를 끄면 안 된다. 꺼도 PostgREST는 계속 돌면서, 있지도 않은 스키마 `pg_pgrst_no_exposed_schemas`를 읽으려다 32초마다 실패한다. 로그와 리포트가 에러로 덮여 진짜 DB 에러가 묻힌다 (2026-12-03에 이 상태를 발견해 바꿨다).
     - SQL 편집기에서 빈 스키마를 만든다.

       ```sql
       create schema if not exists api;
       revoke all on schema api from public, anon, authenticated;
       ```

     - Integrations → Data API → Settings → **Exposed schemas**에서 `api`만 고르고 `public`, `graphql_public`은 뺀다. 저장한 뒤 PostgREST 로그에 `Schema cache loaded 0 Relations`가 나오면 된다.
     - `public`에는 테이블을 만들지 않는다.
2. **접속 정보 확인:** 프로젝트 화면 위의 **Connect** → **Session pooler**에서 접속 정보를 본다.
   - Cloud Run은 IPv4로만 나가고, Supabase 직접 연결은 IPv6라서 풀러를 쓴다.
   - host: 예) `aws-0-ap-northeast-2.pooler.supabase.com`
   - port: `5432`
   - user: `postgres.<프로젝트 ref>`
3. 이 값으로 4단계 GitHub 변수를 만든다.
   - `DATABASE_URL` = `jdbc:postgresql://<host>:5432/postgres?sslmode=require&currentSchema=retrievo`
   - `DATABASE_USERNAME` = `postgres.<프로젝트 ref>`

무료 플랜은 7일 동안 접속이 없으면 프로젝트가 일시 정지된다. 대시보드에서 Restore를 누르면 다시 켜진다.

## 2. Vercel (프론트) — 주소부터 정한다

1. [vercel.com](https://vercel.com)에서 Add New → Project를 열고 `wanja727/retrievo`를 가져온다.
2. **Root Directory**는 `frontend`로 둔다. Framework는 Next.js로 자동으로 잡힌다.
3. **Environment Variables**에 넣는다.
   - `NEXT_PUBLIC_API_MODE` = `http`
   - `RETRIEVO_API_ORIGIN`은 5단계에서 Cloud Run 주소가 나오면 넣는다.
4. Deploy한다. 백엔드가 아직 없어서 화면만 뜬다.
5. 나온 주소를 적어 둔다. 예) `https://retrievo-xxx.vercel.app`
   - 이 주소가 `RETRIEVO_PUBLIC_URL`이 된다.
   - Settings → Domains에서 원하는 `*.vercel.app` 이름으로 바꿀 수 있다.

로그인은 이 운영 주소에서만 된다. 미리보기(Preview) 배포 주소는 카카오, Google, 네이버에 등록되지 않았기 때문이다.

**지금 운영 주소는 `https://retrievo.kr`이다 (2026-12-02).**
- 도메인은 가비아에서 샀고 네임서버도 가비아다. 가비아 DNS 관리에 Vercel이 알려 준 값으로 두 기록을 넣었다.
  - A `@` → `216.198.79.1`
  - CNAME `www` → `b488c0b194dfddba.vercel-dns-017.com.`
- Vercel Settings → Domains: `retrievo.kr`(Production). `www.retrievo.kr`과 예전 주소 `retrievo-tau.vercel.app`은 `retrievo.kr`로 308 영구 이동한다 (경로는 그대로 따라간다).
- 카카오 Redirect URI에는 `https://retrievo.kr/login/oauth2/code/kakao`를 더했다. 예전 주소와 localhost 것도 남겨 두었다.
- 주소를 다시 바꾸면 함께 바꿀 곳: GitHub 변수 `RETRIEVO_PUBLIC_URL`, 카카오 · Google · 네이버의 Redirect URI(네이버는 서비스 URL도), Cloud Scheduler `retrievo-keep-warm`의 주소, Cloud Scheduler `retrievo-reminders`의 주소와 audience(둘은 같은 값이어야 한다), 처리방침 · 약관 · README의 링크, Play Console(앱 콘텐츠, TWA, 결제 알림 주소)

## 3. Google Cloud (백엔드)

**3-1. 준비**
1. [console.cloud.google.com](https://console.cloud.google.com)에서 새 프로젝트를 만든다.
2. 결제 계정을 연결한다. Cloud Run은 무료 사용량 안에서도 결제 계정이 있어야 한다.
3. **결제 → 예산 및 알림**에서 예산 알림을 만든다. 예) 월 ₩1,000, 50%·100%에서 메일
4. 오른쪽 위 **Cloud Shell**을 연다. 아래 명령을 차례로 붙여 넣는다. 로컬에 gcloud를 설치하지 않아도 된다.

**3-2. 기본 설정과 이미지 저장소**

```bash
PROJECT_ID=<프로젝트 ID>
REGION=asia-northeast3
REPO=wanja727/retrievo
gcloud config set project $PROJECT_ID
PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')

gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

# 이미지 저장소. 최근 2개만 남겨서 무료 저장 용량(0.5GB) 안에 둔다
gcloud artifacts repositories create retrievo --repository-format=docker --location=$REGION
cat > cleanup.json <<'EOF'
[
  {"name": "keep-recent", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 2}},
  {"name": "delete-rest", "action": {"type": "Delete"}, "condition": {"olderThan": "1d"}}
]
EOF
gcloud artifacts repositories set-cleanup-policies retrievo --location=$REGION \
  --policy=cleanup.json --no-dry-run
```

**3-3. 서비스 계정과 비밀값**

서비스 계정은 두 개를 만든다.
- `retrievo-run`: 서버가 실행될 때 쓰는 계정
- `retrievo-deploy`: GitHub Actions가 배포할 때 쓰는 계정

```bash
gcloud iam service-accounts create retrievo-run --display-name="Retrievo 서버"
gcloud iam service-accounts create retrievo-deploy --display-name="Retrievo 배포 (GitHub Actions)"
RUN_SA=retrievo-run@$PROJECT_ID.iam.gserviceaccount.com
DEPLOY_SA=retrievo-deploy@$PROJECT_ID.iam.gserviceaccount.com
```

비밀값을 넣는다. `read -rs` 줄에서 값을 붙여 넣고 Enter를 누른다. 화면과 명령 기록에 값이 남지 않는다.

```bash
read -rs -p "Supabase DB 비밀번호: " V && printf '%s' "$V" | gcloud secrets create retrievo-db-password --data-file=- && unset V
read -rs -p "카카오 Client Secret: " V && printf '%s' "$V" | gcloud secrets create retrievo-kakao-secret --data-file=- && unset V
```

서버 계정에 비밀값 읽기 권한을 준다.

```bash
for S in retrievo-db-password retrievo-kakao-secret; do
  gcloud secrets add-iam-policy-binding $S \
    --member=serviceAccount:$RUN_SA --role=roles/secretmanager.secretAccessor
done
```

배포 계정에 권한을 준다.
- Cloud Run 배포
- 이미지 올리기
- 서버 계정으로 실행하기

```bash
gcloud projects add-iam-policy-binding $PROJECT_ID --member=serviceAccount:$DEPLOY_SA --role=roles/run.admin
gcloud artifacts repositories add-iam-policy-binding retrievo --location=$REGION \
  --member=serviceAccount:$DEPLOY_SA --role=roles/artifactregistry.writer
gcloud iam service-accounts add-iam-policy-binding $RUN_SA \
  --member=serviceAccount:$DEPLOY_SA --role=roles/iam.serviceAccountUser
```

**3-4. GitHub Actions 인증 (Workload Identity Federation)**

키 파일 없이 GitHub Actions가 배포 계정으로 로그인하게 한다. 이 저장소의 main에서만 된다.

```bash
gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc github --location=global \
  --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
  --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding $DEPLOY_SA --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"

# 4단계의 GCP_WIF_PROVIDER 값
echo projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github
```

## 4. GitHub 저장소 변수

저장소 → Settings → Secrets and variables → Actions → **Variables** 탭에 넣는다. 비밀값은 여기 두지 않는다. 비밀값은 Secret Manager에 있다.

| 이름 | 값 |
|---|---|
| `GCP_PROJECT_ID` | Google Cloud 프로젝트 ID |
| `GCP_WIF_PROVIDER` | 3-4단계 마지막 줄에 나온 값 |
| `RETRIEVO_PUBLIC_URL` | 2단계 Vercel 주소 (끝에 `/` 없이) |
| `DATABASE_URL` | 1단계 JDBC URL |
| `DATABASE_USERNAME` | `postgres.<프로젝트 ref>` |
| `KAKAO_CLIENT_ID` | 카카오 앱 REST API 키 (공개되는 값). 없으면 카카오 로그인 없이 배포한다. 지금은 쓰지 않아 지워 두었다 |
| `GOOGLE_CLIENT_ID` | Google OAuth 클라이언트 ID. 없으면 Google 로그인 없이 배포한다. 넣는 순서는 아래 "Google, 네이버 로그인" |
| `NAVER_CLIENT_ID` | 네이버 애플리케이션의 Client ID. 없으면 네이버 로그인 없이 배포한다 |
| `RETRIEVO_ADMIN_USER_IDS` | 운영 지표 화면(`/admin`)을 볼 사용자 id. 여러 명이면 공백으로 나눈다 (쉼표는 `--set-env-vars`가 나눠 버린다). 없으면 아무도 못 본다. 정하는 법은 아래 운영 메모의 "운영 지표 화면" |
| `VAPID_PUBLIC_KEY` | 복습 알림의 VAPID 공개 키. 없으면 알림 없이 배포한다. 넣는 순서는 아래 "복습 알림" |

`GCP_PROJECT_ID`가 없으면 배포 단계를 건너뛴다. 그래서 설정이 끝나기 전에도 CI는 그대로 돈다.

## 5. 첫 배포

1. 배포 워크플로를 실행한다.
   - Actions → **Backend** → Run workflow (main)
   - 테스트가 통과하면 배포한다.
2. 배포 로그 끝의 `Service URL`을 확인한다. 예) `https://retrievo-api-xxxx.a.run.app`
3. Vercel에 Cloud Run 주소를 넣고 다시 배포한다.
   - Settings → Environment Variables → `RETRIEVO_API_ORIGIN` = Service URL
   - Deployments → 최신 배포 → **Redeploy**
   - 넘겨줄 주소는 빌드할 때 정해지므로 다시 빌드해야 한다.
4. 카카오 개발자 앱에 Redirect URI를 추가한다.
   - 카카오 로그인 → Redirect URI → `<Vercel 주소>/login/oauth2/code/kakao`
5. Vercel 주소에서 확인한다.
   - 카카오 로그인
   - 오늘 화면
   - 문제 풀기

### Google, 네이버 로그인

카카오 말고 Google과 네이버로도 로그인할 수 있다 (2026-12-10). 둘 다 키를 넣기 전에는 꺼져 있다: 백엔드는 키 없이도 뜨고, 로그인 화면은 Vercel 변수에 적은 것의 버튼만 보인다. 하나만 켜도 된다.

로그인한 곳마다 계정이 따로다. 카카오로 쓰던 사람이 Google로 로그인하면 빈 새 계정이 생긴다. 이메일을 받지 않아서 같은 사람인지 알 수 없다.

**그래서 수단은 하나만 켠다: Google** (2026-12-15, `docs/roadmap.md` "로그인"). 2026-12-19에 아래 순서로 운영을 바꿨다. 카카오 계정의 기록은 `user_identity`에서 Google 로그인의 `user_id`를 원래 id로 고쳐 이었다:

1. 아래 1, 3, 4번으로 Google 키를 넣고 백엔드를 다시 배포한다. 이때까지 로그인 화면은 카카오 그대로다
2. Vercel 변수 `NEXT_PUBLIC_LOGIN_PROVIDERS` = `google`을 넣고 **Redeploy**한다. 로그인 화면, 약관, 처리방침, 계정 삭제 안내의 수단 이름이 함께 바뀐다. 약관과 처리방침의 시행일을 그날로 고친다 (`frontend/src/app/legal`)
3. 운영 주소에서 Google로 로그인해 본다. 카카오톡으로 링크를 보내 그 안에서 열고, Google 버튼이 기본 브라우저로 넘기는지 본다 (`lib/inAppBrowser.ts`)
4. 새로 생긴 Google 계정의 id로 `RETRIEVO_ADMIN_USER_IDS`를 바꾼다 (9번 "운영 지표 화면"). 카카오 계정의 id는 뺀다
5. GitHub 저장소 변수에서 `KAKAO_CLIENT_ID`를 지우고 백엔드를 다시 배포한다. 남겨 두면 버튼은 없어도 `/oauth2/authorization/kakao` 주소로는 카카오 로그인이 된다. 카카오 개발자 앱의 Redirect URI도 지운다

1. **Google:** [Google Cloud 콘솔](https://console.cloud.google.com) → API 및 서비스 → OAuth 동의 화면을 만들고(외부, 범위는 `.../auth/userinfo.profile` 하나) **프로덕션으로 게시**한다. 테스트 상태로 두면 등록한 테스트 사용자만 로그인된다. 사용자 인증 정보 → OAuth 클라이언트 ID(웹 애플리케이션)를 만든다.
   - 승인된 리디렉션 URI: `https://retrievo.kr/login/oauth2/code/google`, 로컬은 `http://localhost:3000/login/oauth2/code/google`
   - 이름만 받는다 (`scope: profile`). 이메일은 받지 않는다
2. **네이버:** [네이버 개발자 센터](https://developers.naver.com/apps) → 애플리케이션 등록 → 사용 API **네이버 로그인**, 제공 정보는 **별명**만 고른다. 환경은 PC 웹.
   - 서비스 URL: `https://retrievo.kr`
   - Callback URL: `https://retrievo.kr/login/oauth2/code/naver`, 로컬은 `http://localhost:3000/login/oauth2/code/naver`
   - 등록 직후는 "개발 중" 상태라 등록한 멤버만 로그인된다. 모두에게 열려면 **네이버 로그인 검수**를 신청해 통과해야 한다
3. 비밀값을 Secret Manager에 넣고 서버 계정에 읽기 권한을 준다 (Cloud Shell, 3단계와 같은 방식). 켜는 것만 한다.

   ```bash
   read -rs -p "Google Client Secret: " V && printf '%s' "$V" | gcloud secrets create retrievo-google-secret --data-file=- && unset V
   read -rs -p "네이버 Client Secret: " V && printf '%s' "$V" | gcloud secrets create retrievo-naver-secret --data-file=- && unset V
   for S in retrievo-google-secret retrievo-naver-secret; do
     gcloud secrets add-iam-policy-binding $S \
       --member=serviceAccount:$RUN_SA --role=roles/secretmanager.secretAccessor
   done
   ```
4. GitHub 저장소 변수에 `GOOGLE_CLIENT_ID`, `NAVER_CLIENT_ID`를 넣고 Actions → **Backend** → Run workflow로 다시 배포한다. 변수가 있는 것만 ID와 비밀값을 붙인다. 비밀값을 만들기 전에 변수부터 넣으면 배포가 실패한다.
5. Vercel → Settings → Environment Variables에 `NEXT_PUBLIC_LOGIN_PROVIDERS` = `kakao,google,naver`(켠 것만)를 넣고 **Redeploy**한다. 빌드할 때 정해지는 값이다. 비우면 카카오 버튼만 보인다.
6. 운영 주소에서 버튼마다 로그인해 본다. 처리방침과 약관이 Google, 네이버를 담고 있는지도 본다 (`frontend/src/app/legal`).

## 6. 문제 파일 자동 배포 (dev-lessons)

dev-lessons main에 문제 파일이 들어가면 자동으로 다시 배포하게 한다.
- dev-lessons의 `Check questions` 워크플로가 검사를 통과하면 이 저장소에 `content-updated` 신호를 보낸다.
- 이 저장소의 Backend 워크플로가 신호를 받아 테스트하고 배포한다.

신호를 보내려면 토큰이 필요하다. 토큰이 없으면 신호를 건너뛰고, 검사는 그대로 통과한다.

1. GitHub → Settings → Developer settings → **Fine-grained personal access tokens** → Generate new token
   - Token name: `dev-lessons → retrievo 배포 신호`
   - Expiration: 1년 (만료되면 다시 만들어 2단계를 반복한다)
   - Repository access: **Only select repositories** → `wanja727/retrievo` 하나만
   - Permissions → Repository permissions → **Contents: Read and write**. 신호(repository dispatch)를 보내는 데 필요한 권한이다. 나머지는 두지 않는다.
2. dev-lessons 저장소 → Settings → Secrets and variables → Actions → **Secrets** 탭 → New repository secret
   - Name: `RETRIEVO_DISPATCH_TOKEN`
   - Secret: 1번에서 만든 토큰
3. 확인: dev-lessons에서 문제 파일을 고쳐 main에 병합한다.
   - dev-lessons Actions의 `Check questions`에서 `notify-retrievo`가 통과한다.
   - 이 저장소 Actions에 `repository_dispatch`로 시작한 Backend 실행이 생긴다.

## 7. 레슨 본문 자동 배포 (dev-lessons → Vercel)

레슨 본문(`/lessons/[slug]`)은 프론트가 빌드할 때 dev-lessons main을 내려받아 정적 페이지로 만든다 (`frontend/scripts/lessons.mjs`).
레슨이 바뀌면 프론트를 다시 빌드해야 반영된다.
- dev-lessons의 `Deploy site` 워크플로가 main을 배포한 뒤 이 저장소에 `lessons-updated` 신호를 보낸다. 토큰은 6단계의 `RETRIEVO_DISPATCH_TOKEN`을 같이 쓴다.
- 이 저장소의 `Frontend redeploy` 워크플로가 신호를 받아 Vercel Deploy Hook을 부른다. 훅이 없으면 건너뛴다.

1. Vercel → retrievo 프로젝트 → Settings → Git → **Deploy Hooks**
   - Name: `dev-lessons`, Branch: `main` → Create Hook. 나온 주소를 복사한다 (이 주소를 아는 사람은 누구나 배포를 시작할 수 있으니 비밀로 둔다)
2. 이 저장소 → Settings → Secrets and variables → Actions → **Secrets** 탭 → New repository secret
   - Name: `VERCEL_DEPLOY_HOOK_URL`
   - Secret: 1번의 주소
3. 확인: Actions → Frontend redeploy → Run workflow. Vercel Deployments에 새 배포가 생긴다.

로컬에서 레슨을 고치면서 앱으로 볼 때는 `LESSONS_DIR`에 dev-lessons 경로를 준다. 이 저장소 옆(`../dev-lessons`)에 있으면 주지 않아도 그것을 쓴다.

```powershell
$env:LESSONS_DIR = "C:\side-project\dev-lessons"; pnpm --dir frontend dev
```

## 운영 메모

- **콜드 스타트:** 한동안 요청이 없다가 처음 들어온 요청은 서버가 켜지는 동안 10초 안팎 기다린다. Cloud Scheduler가 하루 종일 10분마다 깨워 두어 거의 겪지 않는다. 비용 0원을 위해 고른 부분이다. 최소 1대를 켜 두면 월 수천 원이 든다.

Cloud Scheduler 작업은 Cloud Shell에서 만들었다. 일정은 2026-12-03에 콘솔에서 `*/10 6-23 * * *`를 아래 값으로 바꿨다.

```bash
gcloud services enable cloudscheduler.googleapis.com
gcloud scheduler jobs create http retrievo-keep-warm --location=asia-northeast3 \n  --schedule="*/10 * * * *" --time-zone="Asia/Seoul" \n  --uri="https://retrievo.kr/api/lessons" --http-method=GET --attempt-deadline=60s
```
- **핵심 질문의 답 채점 (ADR-027):** 서버는 `ANTHROPIC_API_KEY`가 있으면 사용자가 핵심 질문에 직접 답한 것을 Claude Haiku로 채점한다. 없어도 서버는 뜨고, 채점 요청에 503을 주어 화면이 스스로 체크하기로 넘어간다. 운영에는 2026-11-30에 키를 넣었다 (Anthropic 콘솔의 서비스 계정 `retrievo-server`, 키 이름 `retrievo-prod`). 키를 바꾸거나 새 환경에 넣을 때는 이 순서로 한다.
  - Anthropic 콘솔에서 서비스 계정을 만들어 운영용 키를 발급한다 (사람 계정에 묶지 않는다). 워크스페이스에 월 지출 한도를 건다
  - 비밀값을 넣고 서버 계정에 읽기 권한을 준다 (3단계와 같은 방식)

    ```bash
    read -rs -p "Anthropic API 키: " V && printf '%s' "$V" | gcloud secrets create retrievo-anthropic-key --data-file=- && unset V
    gcloud secrets add-iam-policy-binding retrievo-anthropic-key --member=serviceAccount:$RUN_SA --role=roles/secretmanager.secretAccessor
    ```
  - `.github/workflows/backend.yml`의 `--set-secrets`에 `ANTHROPIC_API_KEY=retrievo-anthropic-key:latest`가 있어야 한다. 비밀값을 만들기 전에 더하면 배포가 실패한다
  - 키를 바꿀 때는 `gcloud secrets versions add retrievo-anthropic-key --data-file=-`로 새 버전을 넣고 다시 배포한다. 키에 만료일이 있으면 그 전에 바꾼다. 만료되면 오류 없이 채점만 꺼진다 (서버 기록에 "채점하지 못했다"가 남는다)
  - 모델, 응답 제한 시간, 하루 채점 한도는 `application.yml`의 `retrievo.grading`에 있다
- **문제 파일이 바뀌었을 때:** dev-lessons main에 들어가면 자동으로 다시 배포한다(6단계). 토큰이 만료됐거나 급할 때는 Actions → Backend → Run workflow로 손으로 배포한다.
- **요금제:** 무료 제한은 `application.yml`의 `retrievo.plans.enforce`로 켠다. 결제를 붙이기 전에는 `false`라 모두에게 열려 있다. 테스터에게 이용권을 줄 때는 Supabase SQL 편집기에서 한 줄을 넣는다.

    ```sql
    insert into retrievo.plan_grant (user_id, plan, source, starts_at, expires_at, note)
    values (<사용자 id>, 'GRANT', 'MANUAL', now(), now() + interval '90 days', '비공개 테스트');
    ```
- **운영 지표 화면 (`/admin`):** 가입자, 답을 낸 사용자(오늘, 이번 주), 1일과 7일 재방문율, 레슨과 복습, AI 채점 비용을 읽기 전용으로 보여 준다. 쓰기 기능은 없다. 관리자는 DB 칸 대신 GitHub 변수 `RETRIEVO_ADMIN_USER_IDS`로 정한다. 관리자가 아니거나 로그인하지 않았으면 화면도 API(`/api/admin/**`)도 없는 주소와 같은 404다.
- **콘텐츠 둘러보기 (`/admin/content`):** 같은 관리자(`RETRIEVO_ADMIN_USER_IDS`)가 모든 레슨의 질문과 문제를 열어 풀어 본다. 풀어 본 답은 학습 기록에 남기지 않는다. 글로 낸 답은 채점 모델을 실제로 부르고, 그 비용은 지표의 AI 채점에 함께 잡힌다 (`docs/roadmap.md` "관리자의 콘텐츠 둘러보기")
  1. 관리자로 쓸 카카오 계정으로 retrievo.kr에 로그인한 뒤, 같은 브라우저에서 `https://retrievo.kr/api/me`를 연다. `"id"`가 내 사용자 id다. 또는 Supabase SQL 편집기에서 찾는다. 가입한 때와 닉네임으로 내 줄을 고른다

     ```sql
     select u.id, u.nickname, u.created_at, i.provider
     from retrievo.users u join retrievo.user_identity i on i.user_id = u.id
     order by u.created_at;
     ```
  2. GitHub 저장소 → Settings → Secrets and variables → Actions → Variables에 `RETRIEVO_ADMIN_USER_IDS` = 그 id를 넣는다. 여러 명이면 `3 12`처럼 공백으로 나눈다
  3. Actions → **Backend** → Run workflow로 다시 배포한다. 배포 워크플로가 `--set-env-vars`로 넣는다. 값을 바꿀 때도 다시 배포해야 반영된다
  4. `https://retrievo.kr/admin`을 연다. 로그아웃한 브라우저(시크릿 창)에서는 404여야 한다
  - 숫자가 아닌 값을 넣으면 서버가 뜨지 않는다. 배포가 실패하고 전 버전이 그대로 돈다. 조용히 무시하면 왜 404인지 찾기 어려워서다
  - 화면을 열 때 Vercel의 proxy(`frontend/src/proxy.ts`)가 백엔드 `/api/admin/access`에 관리자인지 묻는다. 아니면 화면을 그리지 않고 404를 준다. 데이터는 백엔드가 따로 막는다. Vercel에 더 넣을 변수는 없다 (`RETRIEVO_API_ORIGIN`을 쓴다)
  - 사용자와 학습 지표에서는 관리자 계정을 뺀다. AI 채점 비용은 모두 센다. 비용은 `GradingPrices`의 단가와 1달러 1,400원으로 어림한 값이다
  - 채점 실패(모델을 부를 수 없음)와 한도 초과(하루 한도를 넘어 막음)는 `grading_incident` 표에 남겨 센다 (V14, 2026-12-02부터). 그 전의 실패는 Cloud Run 로그에서 "채점하지 못했다"로 찾는다. 실패 이유는 `detail` 칸에 있다

    ```sql
    select service_date, kind, detail, count(*)
    from retrievo.grading_incident
    group by 1, 2, 3 order by 1 desc;
    ```
- **DB 스키마:** 앱 테이블은 Supabase의 `retrievo` 스키마에 있다. Supabase 대시보드 Table Editor에서는 스키마 선택을 `retrievo`로 바꿔야 보인다.
- **비용 상한:**
  - Cloud Run은 최대 1대만 띄운다.
  - 예산 알림은 메일만 보내고 서비스를 멈추지 않는다.

### 복습 알림 (웹 푸시)

복습할 핵심 질문이 있는 날, 사용자가 고른 시각에 "오늘 꺼낼 질문 N개" 알림을 보낸다. 누르면 복습 화면(`/check`)이 열린다.
코드는 `backend`의 `reminder` 패키지, `frontend/public/sw.js`, `frontend/src/lib/push.ts`. 정한 이유는 `docs/roadmap.md`의 "복습 알림".

```
브라우저 ─ 알림 켜기: 권한, 구독(endpoint와 키) ─▶ POST /api/me/push-subscriptions, PUT /api/me/reminder
Cloud Scheduler ─ 30분마다, OIDC 토큰 ─▶ POST /api/reminders/send
서버 ─ 받을 시각이 된 사람 중 오늘 복습이 남고 아직 복습하지 않은 사람 ─▶ 푸시 서비스(Google, Apple, Mozilla) ─▶ 브라우저
```

- 하루에 한 번만 보낸다. 같은 날 다시 불려도 두 번 보내지 않는다. 받을 시각의 호출을 놓치면 두 시간 안의 다음 호출이 보내고, 더 늦으면 그날은 보내지 않는다.
- 알림 내용은 받는 브라우저만 풀 수 있게 암호화한다. 내용에는 복습할 질문 수와 처음 나올 레슨의 제목만 넣는다. 문구는 몇 가지를 날마다 돌려 쓴다 (`reminder/ReminderCopy.java`).
- 푸시 서비스가 없는 구독이라고 답하면(404, 410) 그 구독을 지운다.
- **VAPID 키가 없으면 서버는 뜨고 알림만 꺼진다.** 화면에도 알림 설정이 보이지 않는다. 아래 설정을 마치기 전의 상태다.

켜는 법. 처음 한 번만 한다. 순서를 지킨다: GitHub 변수(3번)를 비밀값(2번)보다 먼저 넣으면 배포가 없는 비밀값을 찾다가 실패한다.

1. **VAPID 키 만들기.** Node가 있는 곳 어디서나 된다 (Cloud Shell에도 있다). `Public Key`와 `Private Key` 두 줄이 나온다.

   ```bash
   npx web-push generate-vapid-keys
   ```

   - 비밀 키는 서버만 안다. 저장소, 채팅, 문서에 적지 않는다. 공개 키는 브라우저에 그대로 나가는 값이다
   - 키를 바꾸면 그동안의 구독은 모두 못 쓰게 된다. 알림을 켠 사람이 앱을 다시 열면 새 키로 다시 구독한다. 그때까지는 알림이 가지 않으니 새지 않은 한 바꾸지 않는다
2. **비밀 키를 Secret Manager에 넣는다** (Cloud Shell, 3-3단계와 같은 방식).

   ```bash
   PROJECT_ID=<프로젝트 ID>
   gcloud config set project $PROJECT_ID
   RUN_SA=retrievo-run@$PROJECT_ID.iam.gserviceaccount.com
   read -rs -p "VAPID 비밀 키(Private Key): " V && printf '%s' "$V" | gcloud secrets create retrievo-vapid-private-key --data-file=- && unset V
   gcloud secrets add-iam-policy-binding retrievo-vapid-private-key --member=serviceAccount:$RUN_SA --role=roles/secretmanager.secretAccessor
   ```
3. **공개 키를 GitHub 변수에 넣는다.** 저장소 → Settings → Secrets and variables → Actions → Variables → `VAPID_PUBLIC_KEY` = 1번의 Public Key
   - 배포 워크플로는 이 변수가 있을 때만 `--set-secrets`에 `VAPID_PRIVATE_KEY=retrievo-vapid-private-key:latest`를 붙인다
4. **발송을 부를 서비스 계정과 Cloud Scheduler 작업을 만든다** (Cloud Shell). 서비스 계정은 "부른 쪽이 우리 작업이다"를 증명하는 데만 쓴다. 권한은 주지 않는다.

   ```bash
   gcloud iam service-accounts create retrievo-scheduler --display-name="Retrievo 알림 발송 (Cloud Scheduler)"
   gcloud scheduler jobs create http retrievo-reminders --location=asia-northeast3      --schedule="0,30 6-23 * * *" --time-zone="Asia/Seoul"      --uri="https://retrievo.kr/api/reminders/send" --http-method=POST      --oidc-service-account-email=retrievo-scheduler@$PROJECT_ID.iam.gserviceaccount.com      --oidc-token-audience="https://retrievo.kr/api/reminders/send"      --attempt-deadline=180s
   ```

   - 사용자가 고를 수 있는 시각이 오전 6시부터 오후 11시 30분까지 30분 단위라 그 시간에 30분마다 부른다. 처음에는 한 시간 단위(`0 6-23 * * *`)로 만들었고, 30분 단위를 넣으면서 콘솔에서 일정을 바꾼다. 바꾸기 전에는 30분으로 고른 사람이 다음 정각에 받는다(늦게라도 보내는 두 시간 안이라 빠지지는 않는다). 무료로 쓸 수 있는 작업 3개 가운데 두 번째다 (`retrievo-keep-warm` 다음)
   - 서비스 계정의 이름은 `retrievo-scheduler`여야 한다. 배포 워크플로가 `REMINDER_SERVICE_ACCOUNT`를 `retrievo-scheduler@<프로젝트 ID>.iam.gserviceaccount.com`으로 넣는다
   - audience는 서버의 `retrievo.reminders.audience`와 같아야 한다. 기본값은 `<RETRIEVO_PUBLIC_URL>/api/reminders/send`다
5. **백엔드를 다시 배포한다.** Actions → Backend → Run workflow (main)
6. **확인한다.**
   - `https://retrievo.kr/api/push/config`를 열면 `"enabled":true`와 공개 키가 보인다. `false`면 키를 읽지 못한 것이다. Cloud Run 로그에서 "VAPID 키"를 찾는다
   - Cloud Scheduler → `retrievo-reminders` → **강제 실행**. 결과가 성공이고 Cloud Run 로그에 `복습 알림: N시 M분, 대상 0명, ...`이 남으면 연결된 것이다
   - 결과가 401이면 서버가 토큰을 믿지 못한 것이다. 로그의 "알림 발송 호출의 토큰을 확인하지 못했다" 뒤에 이유가 있다. audience와 서비스 계정 이름을 4번과 맞춘다.
     2026-12-03에 운영에서 강제 실행이 성공했다. Vercel을 거쳐 공개 Cloud Run으로 가는 이 구성에서 토큰은 서명이 붙은 채로 닿는다
   - 그다음 아래 "실제 기기에서 확인"을 한다

실제 기기에서 확인. 알림이 실제로 오는지는 푸시 서비스와 기기를 거쳐야 알 수 있어서 자동 테스트로는 볼 수 없다.

1. **Android Chrome**: `retrievo.kr`에 로그인 → "나" → 복습 알림을 켠다 → 브라우저의 권한 창에서 허용 → **시험 알림 보내기**. 몇 초 안에 "알림이 켜졌어요"가 온다. 누르면 앱이 열린다
2. **설치한 앱(PWA)**: Chrome 메뉴 → "앱 설치"(또는 홈 화면에 추가)로 설치한 뒤 그 앱에서 1번을 한다. 앱을 닫아 둔 채로도 오는지 본다
3. **아이폰** (iOS 16.4 이상): Safari나 Chrome 탭에서는 켜기 대신 "홈 화면에 추가하면..." 안내가 보여야 한다. 공유 → 홈 화면에 추가 → 홈 화면의 Retrievo를 열어 로그인 → 1번을 한다
4. **고른 시각의 발송**: 어제 레슨을 하나 풀어 오늘 복습할 질문이 있는 계정으로, 오늘 복습하기 전에 받는 시각을 다음 정각이나 30분으로 바꾼다. 그 시각에서 1분 안에 질문 수와 레슨 제목이 든 알림이 오고(문구는 날마다 다르다), 누르면 `/check`가 열린다
   - 고른 시각이 오늘 이미 지났으면 내일부터 보낸다. 오후 3시 20분에는 오후 4시 이후를 골라야 오늘 온다
   - Cloud Scheduler의 강제 실행으로는 앞당길 수 없다. 서버는 호출된 시각으로 받을 사람을 고르므로, 강제 실행은 그 시각에 받을 사람이 있을 때만 보낸다
5. **레슨을 마친 화면의 제안**: 알림을 켜지 않은 브라우저에서 레슨 문제를 끝내면 "내일 알려 드릴까요?"가 보이고, 화면 아래의 큰 버튼이 "알림 받기"가 된다. "알림 받기"를 눌렀을 때만 권한 창이 뜬다. "괜찮아요"를 누르면 다음 레슨부터 보이지 않는다
6. **끄기**: "나"에서 끄면 시험 알림 버튼이 사라지고, 다음 받을 시각에 알림이 오지 않는다. 로그아웃해도 그 기기에는 오지 않는다

알아 둘 것

- 받은 사람 수는 Cloud Run 로그의 `복습 알림:` 줄로 본다. 구독과 설정은 Supabase SQL 편집기에서 본다

  ```sql
  select s.user_id, s.enabled, s.hour, s.last_sent_date,
         (select count(*) from retrievo.push_subscription p where p.user_id = s.user_id) as devices
  from retrievo.reminder_setting s order by s.user_id;
  ```
- 로그에 "알 수 없는 푸시 서비스의 구독을 받지 않았다: <호스트>"가 남으면 새 브라우저의 푸시 서비스다. 믿을 수 있는 곳이면 `application.yml`의 `retrievo.push.allowed-hosts`에 더한다. 서버가 그 주소로 요청을 보내기 때문에 아는 곳만 받는다
- Android 앱(TWA)을 내면 알림은 앱의 이름으로 온다 (알림 위임). 서버와 화면은 고칠 것이 없고, Bubblewrap으로 포장할 때 알림 위임을 켠다
- 알림을 켠 사람이 휴대폰 설정에서 알림을 막으면 서버는 알 수 없다. 푸시 서비스가 구독을 없앤 뒤에야 지워진다

### 방문 통계 (PostHog)

가입하지 않고 떠나는 사람이 어디서 나가는지 본다. 코드는 `frontend/src/lib/analytics.ts`, 정한 이유는 `docs/roadmap.md`의 "운영".
Vercel에 키가 있는 배포에서만 수집한다. 키가 없으면 아무것도 보내지 않는다.

켜는 법

1. PostHog 프로젝트의 Settings → Project에서 **Project API key**(`phc_`로 시작)와 지역(US 또는 EU)을 확인한다.
2. Vercel의 Settings → Environment Variables에 **Production에만** 넣는다. 미리보기와 로컬에는 넣지 않는다.
   - `NEXT_PUBLIC_POSTHOG_KEY` = 프로젝트 키. 브라우저에 그대로 실리는 공개 값이다
   - `NEXT_PUBLIC_POSTHOG_HOST` = `https://us.i.posthog.com` (EU면 `https://eu.i.posthog.com`). 비우면 US
3. 다시 배포한다 (`NEXT_PUBLIC_` 값은 빌드할 때 들어간다).
4. PostHog의 Settings → Project → **Discard client IP data**를 켠다. 처리방침에 IP를 저장하지 않는다고 적었다.
   - Data management → Transformations의 **GeoIP는 멈춰 둔다**(Pause). 켜 두면 IP를 버리기 전에 도시, 우편번호, 위도와 경도를 이벤트에 붙인다. 처리방침에 위치를 받는다고 적지 않았다 (2026-12-03에 멈춤)
5. EU 지역을 골랐으면 처리방침 5조 PostHog 카드의 "이전 국가"를 고친다. 지금은 미국으로 적혀 있다.

보내는 것

- 화면 이동(`$pageview`, `$pageleave`)과 아래 이벤트 7개뿐이다. 자동 수집, 화면 녹화, 설문, 기능 플래그는 꺼 두었다.
- 회원번호, 닉네임, 학습자가 쓴 답은 보내지 않는다. `/admin`에서는 보내지 않는다.
- **운영자의 방문 빼기**: `/admin`을 한 번 연 브라우저는 그 뒤로 어느 화면에서도 보내지 않는다 (`localStorage`의 `retrievo.analytics.off`).
  쓰는 기기와 브라우저마다 `/admin`을 한 번씩 열어 둔다. 브라우저 데이터를 지우면 다시 열어야 한다.
  IP와 회원번호를 보내지 않아서 PostHog의 "Filter out internal and test users"로는 운영자를 가려낼 수 없다.

| 이벤트 | 언제 |
|---|---|
| `lesson_read` | 레슨 본문을 25, 50, 75, 100%까지 읽음 (`depth`). 레슨을 한 번 여는 동안 깊이마다 한 번 |
| `try_started` | 로그인하지 않은 사람이 레슨 끝의 "문제로 확인하기"를 누름 |
| `try_completed` | 그 문제를 끝까지 풂 |
| `login_clicked` | 로그인 버튼을 누름. `provider`는 `kakao`, `google`, `naver` |
| `member_session_started` | 로그인한 채로 탭에서 처음 화면을 엶. `joined_today`가 true면 오늘 가입한 사람 |
| `lesson_quiz_started` | 로그인한 사람이 레슨 문제를 시작함 |
| `lesson_completed` | 로그인한 사람이 레슨 문제를 끝냄 |

가입 깔때기는 PostHog의 Product analytics → New insight → Funnel에서 이 순서로 만든다:
`$pageview` → `lesson_read`(`depth = 100`) → `try_started` → `try_completed` → `login_clicked` → `member_session_started`(`joined_today = true`) → `lesson_completed`.

방문을 잇는 값은 탭마다 따로라서, 같은 사람이 다음 날 다시 오면 새 방문자로 세어진다. 가입 전 이탈을 보는 데는 문제가 없다.

유입 경로 (어느 글에서 온 사람이 가입까지 가는가)

밖에 올리는 링크에는 `utm_source`와 `utm_campaign`을 붙인다. PostHog가 주소에서 읽어 그 방문의 이벤트에 붙이므로 코드는 고치지 않는다.
깔때기에서 Breakdown을 `UTM source`로 두면 글마다 어디까지 갔는지 보인다.

- `utm_source`: 올린 곳. 소문자로 정해 둔 것만 쓴다: `velog`, `tistory`, `geeknews`, `okky`, `careerly`, `kakao`(직접 보낸 링크)
- `utm_campaign`: 글이나 묶음의 이름. 짧은 영문과 하이픈으로 쓴다. 예) `llm-grading`, `cold-start`
- 예) `https://retrievo.kr/lessons/jpa-n-plus-1?utm_source=velog&utm_campaign=llm-grading`
- 이름, 이메일처럼 사람을 알아볼 값은 주소에 넣지 않는다.

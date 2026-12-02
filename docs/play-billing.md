# Google Play 결제 설정

유료 요금제는 Android 앱(PWA를 감싼 TWA) 안에서 Google Play로 판다. 코드는 들어 있고, 아래 설정을 마쳐야 결제가 열린다.
서버는 `PLAY_PACKAGE_NAME`이 비어 있으면 결제를 받지 않고, 화면은 "결제는 정식 출시 때 열려요"를 보인다.

## 흐름

```
앱(TWA) ─ Digital Goods API로 상품 · 가격 조회 ─▶ Google Play
앱      ─ Payment Request로 결제 ──────────────▶ Google Play ─ 구매 토큰 ─▶ 앱
앱      ─ POST /api/me/purchases/play (상품, 토큰) ─▶ 서버
서버    ─ purchases.subscriptionsv2 / products 조회 ─▶ Play Developer API
서버    ─ plan_grant에 이용권, 구독 승인 / 패스 소비 ─▶ Play Developer API
Google Play ─ 실시간 알림(RTDN) ─▶ Pub/Sub ─ 푸시(OIDC) ─▶ POST /api/play/notifications ─ 다시 조회해 반영
```

- 구독은 사흘 안에 승인(acknowledge)하지 않으면 Google이 환불한다. 서버가 구매를 받을 때 바로 승인한다.
- 3개월 패스는 일회성 상품이다. 서버가 소비(consume)해서 다시 살 수 있게 한다. 남은 이용권이 있으면 그 뒤에 이어 붙인다.
- 알림은 "바뀌었다"는 신호다. 서버는 알림의 내용을 믿지 않고 Play API에서 상태를 다시 읽는다.
- 계정을 지우면 결제로 생긴 이용권은 `user_id`를 비우고 5년 남긴다 (개인정보처리방침 3번).

## 1. 사업자 정보와 Play Console 앱

1. Play Console 개발자 계정의 결제 프로필에 판매자 정보(사업자등록 후 상호와 사업자번호)를 넣는다. 판매자 정보가 없으면 유료 상품을 만들 수 없다.
2. 앱을 만든다. **패키지 이름은 한 번 정하면 바꿀 수 없다.** 예: `app.retrievo.twa`
3. 앱 콘텐츠: 개인정보처리방침 `https://retrievo-tau.vercel.app/legal/privacy`, 계정 삭제 `https://retrievo-tau.vercel.app/account-deletion`

## 2. TWA 앱 만들기 (Bubblewrap)

```bash
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://retrievo-tau.vercel.app/manifest.webmanifest
```

- `twa-manifest.json`에 `"features": { "playBilling": { "enabled": true } }`를 넣는다.
- 서명 키(keystore)는 Bubblewrap이 만든다. **키와 비밀번호는 잃어버리면 앱을 갱신할 수 없으니 따로 보관한다.** 저장소에 넣지 않는다.
- Play App Signing을 켜고, Play Console이 보여 주는 앱 서명 인증서의 SHA-256을 `frontend/public/.well-known/assetlinks.json`에 넣는다. 그래야 주소창 없이 열린다.

## 3. 상품

Play Console → 수익 창출 → 상품. id는 `application.yml`의 `retrievo.play.products`와 같아야 한다.

| id | 종류 | 설정 |
|---|---|---|
| `retrievo_monthly` | 구독 | 기본 요금제 1개, 1개월 자동 갱신 |
| `retrievo_yearly` | 구독 | 기본 요금제 1개, 1년 자동 갱신 |
| `retrievo_pass_3m` | 일회성 상품 | 소비성. 서버가 90일을 준다 |

가격은 Play Console에서 정한다. 앱과 서버에는 가격을 적지 않는다.

## 4. Play Developer API 권한 (키 파일 없이)

서버는 Application Default Credentials로 부른다. Cloud Run에서는 서비스의 서비스 계정(`$RUN_SA`)이다.

1. Google Cloud에서 `androidpublisher.googleapis.com`을 켠다: `gcloud services enable androidpublisher.googleapis.com`
2. Play Console → 사용자 및 권한 → 새 사용자 초대 → `$RUN_SA` 이메일. 앱 권한에 "재무 데이터 보기", "주문 및 구독 관리"를 준다.
3. 권한이 반영되기까지 하루쯤 걸릴 수 있다.

## 5. 실시간 개발자 알림 (Pub/Sub)

```bash
gcloud pubsub topics create play-rtdn
# Play가 이 주제에 게시할 수 있게 한다
gcloud pubsub topics add-iam-policy-binding play-rtdn \
  --member=serviceAccount:google-play-developer-notifications@system.gserviceaccount.com --role=roles/pubsub.publisher
# 푸시 구독. 요청마다 이 서비스 계정의 OIDC 토큰을 붙인다
gcloud iam service-accounts create play-rtdn-push
gcloud pubsub subscriptions create play-rtdn-push --topic=play-rtdn \
  --push-endpoint=https://retrievo-tau.vercel.app/api/play/notifications \
  --push-auth-service-account=play-rtdn-push@$PROJECT_ID.iam.gserviceaccount.com \
  --push-auth-token-audience=retrievo-play-rtdn
```

Play Console → 수익 창출 설정 → 실시간 개발자 알림에 주제 `projects/$PROJECT_ID/topics/play-rtdn`을 넣고 "테스트 알림 보내기"를 누른다. 서버 기록에 "Play 테스트 알림을 받았다"가 남으면 연결된 것이다.

## 6. 서버 환경 변수

`.github/workflows/backend.yml`의 Cloud Run 배포에 더한다.

| 변수 | 값 |
|---|---|
| `PLAY_PACKAGE_NAME` | 1번의 패키지 이름 |
| `PLAY_RTDN_AUDIENCE` | `retrievo-play-rtdn` (5번의 audience) |
| `PLAY_RTDN_SERVICE_ACCOUNT` | `play-rtdn-push@$PROJECT_ID.iam.gserviceaccount.com` |

## 7. 시험하고 켜기

1. Play Console → 라이선스 테스트에 테스터 Google 계정을 넣는다. 테스터는 실제로 돈이 나가지 않고, 구독 주기가 몇 분으로 줄어 갱신 · 만료 알림을 빨리 볼 수 있다.
2. 비공개 테스트 트랙의 앱으로 구매, 갱신, 해지, 환불(Play Console 주문 관리), 구매 복원을 확인한다.
3. 모두 맞으면 `application.yml`의 `retrievo.plans.enforce`를 `true`로 바꿔 무료 제한을 켠다.

## 운영

- 결제 기록 정리: 계정을 지운 지 5년이 지난 결제 기록은 지운다. 1년에 한 번 Supabase SQL 편집기에서 실행한다.

  ```sql
  delete from retrievo.plan_grant where user_id is null and updated_at < now() - interval '5 years';
  ```

# ARTIST RADAR

기사 요약과 공개 아티스트 관계를 바탕으로 취재 후보를 검토하는 React · Node.js 웹앱입니다.

## Google AI Studio Build에서 실행

1. 이 프로젝트의 소스 파일을 본인 GitHub 저장소에 올립니다. 비공개 저장소를 권장합니다. `.env`, `node_modules`, `dist`는 Git에 추가하지 않습니다.
2. [Google AI Studio Build](https://aistudio.google.com/apps)에서 **Add files (+) → Import from GitHub**를 선택하고 해당 저장소를 가져옵니다. 프리뷰가 자동 실행되지 않으면 Build에서 다음과 같이 요청합니다.

   > 가져온 ARTIST RADAR 프로젝트의 기존 소스를 사용해 npm install과 npm run dev로 프리뷰를 실행해줘. 서버는 server.mjs이고 PORT 환경변수를 읽어. 화면과 연결 로직을 유지해줘. 새 Gemini 호출이나 가상 데이터를 추가하거나 앱을 배포하지 마.

3. Dify의 게시된 Workflow에서 **액세스 지점 → 백엔드 서비스 API**를 엽니다. API 키가 아직 없으면 발급합니다.
4. Google AI Studio 프로젝트 **Settings → Secrets**에 다음 두 값을 직접 입력합니다. 키는 채팅이나 프런트엔드 코드에 넣지 않습니다.

   | 이름 | 값 |
   | --- | --- |
   | `DIFY_API_BASE_URL` | Dify가 표시하는 기본 API 주소. 예를 들어 `https://api.dify.ai/v1`. 이 뒤에 서버가 `/workflows/run`을 붙입니다. |
   | `DIFY_API_KEY` | 해당 Workflow 서비스 API 키 |

5. 프리뷰 서버를 다시 시작한 후 대시보드에서 키워드를 한 번 실행합니다. **실제 응답 검증 완료** 상태와 실제 사건 목록을 확인합니다. 스키마 오류가 나오면 Dify 실행 기록과 출력 노드에서 화면에 표시된 필드를 확인합니다.

[Google AI Studio Build 공식 문서](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)

## 로컬 실행

Node.js 22.16 이상에서 아래를 실행합니다. 로컬에서 실제 API를 사용할 경우 `.env.example`을 복사해 `.env`를 만든 뒤 같은 두 값을 직접 입력합니다.

```sh
npm install
npm run dev
```

기본 주소는 `http://localhost:3000`입니다. 프로덕션 빌드는 `npm run build`, 실행은 `npm start`입니다.

## 연결과 기능

- 브라우저는 같은 서버의 `/api/run`을 호출합니다. 서버는 Dify `POST /workflows/run`으로 `keyword`, `start_date`, `end_date`, `response_mode: "blocking"`, 브라우저별 비식별 `user`를 전달합니다.
- 날짜 필터는 미구현입니다. 계약에 필요한 날짜 입력에는 서울 기준 당일을 전달합니다.
- 서버는 성공 상태, `data.outputs`의 12개 변수, JSON으로 인코딩된 뉴스 배열, 사건·후보 식별자, 후보 배열과 집계 일치를 검사합니다. 실제 Workflow 실행에서 다른 형태가 확인되면 `workflow.mjs`의 계약을 실제 값에 맞춥니다. 긴 분석에서 blocking 응답이 끊기면 Dify 실행 기록을 먼저 확인합니다.
- 작품·공연·광고 등 공개 관계는 [아티스트 DB](https://github.com/impjeong03-collab/artist-radar-db)의 `ARTIST_RELATIONS.json`을 조회합니다.
- 분석 결과는 현재 탭에, 저장한 사건은 해당 브라우저의 로컬 저장소에 보관합니다. 점수가 비어 있으면 **평가 보류**, 영향 값이 없으면 **미확인**으로 표시합니다.
- 추가 자료 분석과 언론사 맞춤 URL은 준비 중입니다. 이 버전은 계정 인증이 없는 개인 프리뷰용입니다. 실제 Workflow 실행은 연결된 서비스의 사용량에 반영될 수 있습니다.

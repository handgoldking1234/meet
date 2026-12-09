# 나어때? (meet) — 작업 안내서

새로 받아 이어서 고칠 때 먼저 읽는 문서입니다.

## 한 줄 요약
남녀 단체미팅 매칭 앱. 방을 만들고 이성을 몰래 한 명 고르면, 서로 고른 경우에만 동시에 공개된다. 사랑의 온도(매너 평가)·하트 랭킹·카카오 로그인.

- 주소: https://meet.iux.kr (Vercel 연결 필요) · 허브: app.iux.kr 두 번째 줄
- 데이터: Supabase **iux-cloud** (`flrdiplgoeyuvffwxvhq`) — `meet_` 로 시작하는 표·함수만 이 앱 것

## 파일
```
index.html          화면 틀 + CSS (빌드 없음)
js/app.js           앱 전체 동작 (Supabase 연결)
js/crop.js          사진 자르기 화면 (window.cropImage) — 프로토타입에도 같은 코드가 들어 있음
prototype/index.html 예전 클릭 프로토타입 (가짜 데이터, 참고용)
docs/DB.md          표·서버 함수·규칙 정리
```

## 확정된 결정
| 항목 | 결정 |
|---|---|
| 로그인 | 카카오 (Supabase Auth, iux-cloud에 이미 켜져 있음) |
| 규칙 | 모든 규칙은 **서버 함수**(`meet_*` RPC)에서 지킨다. 화면은 보여 주기만 |
| 성별·출생연도 | 처음 한 번만 입력, 이후 서버가 잠금 (PASS 연동 전 임시) |
| 사진 | 비공개 저장소 `meet-photos/{사용자id}/…`, 1장 필수, 공개 범위(매칭된 상대만/같은 방). 올릴 때와 크게 보기에서 자르기(1:1·4:5·원본, 확대·이동·회전), 최대 1080px JPEG |
| 방 비번 | 해시로 `meet_room_secrets`에만 저장. 10분에 5번 틀리면 잠김 |
| 공개방 | 모르는 사람은 신청→방장 수락, 방장 친구는 코드+비번으로 바로 입장 |
| 온도 | 매너만 평가, 엇갈린 선택 50%, 혼자 준 나쁜 평가 보류, ±0.6° 제한, 48시간 뒤 일괄 반영 |
| 재확인 | 새 기기·180일 미접속 → 카카오 재로그인(15분 이내) + 성별·출생연도 확인 |
| 아이콘 | Lucide |

## 아직 안 된 것
- PASS 본인인증(사업자 계약 필요) → `meet_profiles.verified`를 서버(서비스 키)에서 true로
- 얼굴 인증(셀카 비교) → `meet_profiles.face`
- 신고 누적(`reauth_required`) 해제는 관리자가 직접

## 자주 하는 수정
- 서버 규칙 바꾸기: Supabase에서 `meet_*` 함수 수정 → `docs/DB.md`도 맞추기
- 화면 문구: `js/app.js`의 `pageHTML`, `roomHTML`, `sheetHTML`, `renderView`

## 공통 원칙
IUX 전체 원칙은 iux-app 저장소 `CLAUDE.md`를 따른다(한국어, 공개 저장소라 비밀키 금지 — anon 키만 코드에, main은 배포 상태).

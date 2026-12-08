# 나어때? — 단체미팅 쌍방 매칭 앱

남녀 단체미팅에서 방을 만들고, 이성을 몰래 한 명 고르면 서로 고른 경우에만 동시에 공개되는 앱입니다.

- 주소: https://meet.iux.kr
- 정적 페이지(`index.html` + `js/app.js`) + Supabase(iux-cloud). 빌드 과정 없음.
- 예전 클릭 프로토타입: `prototype/index.html`

## 기능
- 카카오 로그인, 프로필(성별·출생연도 잠금, 사진 1장 필수, 최대 6장, 공개 범위 설정)
- 공개방(참여 신청 → 방장 수락, 반쪽 방) / 비공개방(코드 + 비밀번호)
- 위치, 남녀 인원(1:1~8:8, 다르게도), 나이 범위
- 실시간 대기실 → 몰래 선택(패스 가능) → 모두 고르면 동시 공개 → 2라운드
- 커플 1:1 실시간 채팅
- 사랑의 온도(보복 평가 방지 규칙), 하트 랭킹(전체·남자·여자, 이번 주·누적)
- 당근식 재확인(새 기기·오랜만의 로그인)

자세한 데이터 구조와 규칙: `docs/DB.md` · 작업 안내: `CLAUDE.md`

## 처음 배포할 때 한 번만
1. Supabase iux-cloud → Authentication → URL Configuration → Redirect URLs에 `https://meet.iux.kr/**` 추가
2. Vercel에서 이 저장소 Import → 도메인 `meet.iux.kr` 추가, 가비아 DNS `meet` CNAME → `cname.vercel-dns.com.`

## 아직 안 된 것
PASS 본인인증, 얼굴(셀카) 인증 — 사업자 계약·외부 서비스 연동 후 추가

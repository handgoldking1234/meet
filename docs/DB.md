# 나어때? 데이터 구조 (Supabase iux-cloud)

모든 표는 `meet_` 로 시작하고 RLS(보안 규칙)가 켜져 있다. 로그인하지 않은 사용자(anon)는 `meet_list_rooms`만 쓸 수 있다.

## 표
| 표 | 내용 | 앱에서 직접 |
|---|---|---|
| `meet_profiles` | 닉네임·성별·출생연도·소개·사진 경로·사진 공개 범위·온도·하트·인증 여부 | 읽기(로그인 사용자 전체), 내 것만 만들기/고치기. 온도·하트·인증·기기 정보는 트리거가 막음 |
| `meet_rooms` | 방(코드·공개 여부·반쪽 방·장소·남녀 인원·나이 범위·상태·라운드) | 공개방 또는 내가 속한 방만 읽기 |
| `meet_room_secrets` | 방 비밀번호 해시 | 불가 |
| `meet_members` | 방 참가자(대기 pending / 수락 accepted / 거절 / 나감) | 같은 방 수락자끼리 읽기 |
| `meet_picks` | 라운드별 몰래 선택 | 내 선택만 읽기 |
| `meet_matches` | 서로 고른 커플 | 같은 방 사람·당사자 읽기 |
| `meet_messages` | 1:1 대화 | 커플 당사자만 읽기·쓰기 |
| `meet_ratings` | 매너 평가·하트 | 내가 쓴 것만 읽기 (쓰기는 함수로) |
| `meet_hearts` | 반영된 하트 (랭킹용) | 불가 |
| `meet_temp_log` | 온도 변화 기록과 이유 | 내 것만 |
| `meet_reports` | 신고 | 불가 |
| `meet_pw_attempts` | 비번·재확인 실패 기록 | 불가 |

저장소: `meet-photos`(비공개, 3MB, jpg/png/webp). 읽기는 `meet_can_see_photos(주인)` 규칙.

## 서버 함수 (RPC)
| 함수 | 하는 일 |
|---|---|
| `meet_list_rooms()` | 3일 안에 만든 모집 중 공개방 목록 + 남녀 인원 |
| `meet_create_room(p_open, p_half, p_title, p_place, p_m, p_w, p_a1, p_a2, p_pw)` | 방 만들기 (방장 자동 입장, 진행 중 방 3개까지) |
| `meet_room_by_code(p_code)` | 코드로 방 찾기 |
| `meet_join_invite(p_code, p_pw)` | 코드+비번으로 바로 입장 (나이·성별 자리 확인) |
| `meet_apply(p_room, p_intro)` / `meet_cancel(p_room)` | 공개방 참여 신청 / 취소 |
| `meet_decide(p_room, p_user, p_accept)` | 방장 수락·거절 |
| `meet_start(p_room)` | 방장: 선택 시작(남녀 자리 다 찼을 때) / 결과 후 다음 라운드 |
| `meet_pick(p_room, p_target)` | 몰래 선택(null = 패스). 모두 고르면 커플 계산 후 공개 |
| `meet_room_view(p_room)` | 방 화면에 필요한 정보 한 번에 |
| `meet_leave(p_room)` / `meet_close(p_room)` | 나가기 / 방장이 닫기 |
| `meet_rate(p_room, p_items)` | 평가 보내기 → 조건 되면 `meet_settle` |
| `meet_settle_due()` | 48시간 지난 평가 일괄 반영 (앱 시작 때 호출) |
| `meet_ranking(p_gender, p_period)` | 하트 랭킹 (all/M/F, week/all) |
| `meet_profile_card(p_user)` | 프로필 카드 |
| `meet_my_rooms()` / `meet_my_chats()` | 내 미팅 / 내 대화 |
| `meet_report(p_target, p_reason)` | 신고 |
| `meet_inbox()` | 알림 숫자(받은 참여 신청, 선택할 차례, 평가할 미팅) |
| `meet_admin_overview()` / `meet_admin_set(p_user, p_field, p_value)` / `meet_admin_close_room(p_room)` | 운영자 화면용. `public.is_admin()`(IUX 관리자)만 가능. `p_field`는 `blocked`·`verified` |
| `meet_check_device(p_device)` / `meet_confirm_device(p_device, p_birth_year, p_gender)` | 새 기기·장기 미접속 재확인 |

내부 전용(앱에서 못 부름): `meet_settle`, `meet_flag_mismatch`, `meet_check_fit`, `meet_rater_unreliable`.

## 온도 반영 규칙 (`meet_settle`)
- 좋았어요 +0.3, 보통 0, 아쉬웠어요 −0.4 (이유 필수)
- 내가 고르지 않았는데 나를 고른 사람의 평가 ×0.5
- 평가 신뢰도 낮은 사람(최근 나쁜 평가 3건 이상 중 70% 이상이 혼자만 준 것) ×0.5
- 같은 이유의 나쁜 평가가 90일 안에 2명 이상일 때만 반영, 아니면 보류
- 한 미팅에 ±0.6° 제한
- 방 참가자가 모두 평가했거나 공개 후 48시간이 지나면 한꺼번에 반영 (익명)
- "사진·나이·성별이 달라요" 신고가 2명 이상이면 `reauth_required` → 참여 중지

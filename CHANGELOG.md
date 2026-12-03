# Changelog

Each version is a git tag (`vX.Y.Z`) and a GitHub release. Pin the one you have reviewed.

## 0.12.0 — 2026-12-03

- 고해상도 캐릭터 시트 지원: 1배·2배·4배, 12~15행, 전체·개별 시트 크기로 자동 판별, PNG 상한 24 MiB.
- 2배·4배 시트는 평탄색 복원 후 곡선 윤곽으로 변환, 토끼와 같은 매끈한 그림체.
- 배경은 SVG 한 장 우선, 넘칠 때만 방·인물 고정 2장으로 분할, 걷기·착석 순간마다 다시 그리던 동작 제거 (3명 입장 시 분당 27회 → 1회).
- 4배 규격: 칸 288×384, 중심 x=144, 발 기준선 y=368, 16~24색 평탄 채색 권장.

## 0.11.1 — 2026-12-03

- 사용자 캐릭터 생활 동작: 발 기준 호흡, 8~20초마다 고개 움직임·체중 이동, 간식 때 끄덕임.
- 옆자리에서 허용 동작이 없어 PNG만 정지해 있던 문제 수정, 빈손 대기 중에도 움직임 유지.
- 자리가 없을 때 문 앞에 섰다가 바로 나가던 문제 수정: 작업자 좌석 예약, 오래 앉은 방문자 양보, 커피·카운터·창가·화분 앞 서서 쉬기 지점 추가.

## 0.11.0 — 2026-12-03

- 배경을 여러 장의 SVG로 겹쳐 그림, 장당 용량 한도를 따로 사용.
- 사용자 캐릭터를 원본 PNG 색·투명도 그대로 표시, 색 줄이기로 생기던 얼굴 얼룩 해소 (원본 대비 평균 색 차이 약 14 → 4.4).
- 당근 씹기를 0.10.4의 빠른 오물오물로 복원, 긴 식사는 씹기 묶음·쉬기·한입 반복으로 구성.
- 토끼 간식 성격 6종: 활발, 차분, 수줍음, 덜렁거림, 먹보, 다이어트 중.
- 사용자 시트에 선택형 행복 표정 행(13~15행) 지원, 이벤트 순간에만 웃는 얼굴 표시.
- 앉을 때 눌림, 출발 준비 동작, 걸을 때 들썩임, 머리 위 이모트(♥ ! … Zz 땀방울), 같은 자리 손님끼리 가끔 대화.

## 0.10.5 — 2026-12-03

- 사용자 캐릭터 그림을 픽셀 조각 대신 곡선 윤곽으로 변환, 가장자리 자글거림 해소 (포즈당 용량 약 60% 감소).
- 쉬는 캐릭터는 소품 하나만 사용, 앉을 때 기본 커피잔·소파 휴대폰 제거, 컵은 음료 동작에서만 표시.
- 옆으로 앉은 자리에서 책 읽기·카메라·사진 보기·만들기·삐짐 제외, 정면 소파에서만 사용.
- 휴식 동작을 동작당 약 27~60초로 길게 변경 (당근은 네 번에 나눠 약 45초), 동작 사이 빈손 휴식.
- 카페 방문 5~10분 간격, 최대 3명 함께 입장, 착석 후 5~10분 체류.
- 일하러 불리면 소품 즉시 제거 후 바로 이동.
- `override-characters` 폴더 삭제·재추가·빈 폴더·불량 PNG 때 토끼와 사용자 캐릭터 전환 안정화.

## 0.10.4 — 2026-12-02

- 기본 토끼와 당근 간식을 유지하고, `override-characters` 폴더에 넣은 PNG와 선택 동작 설정을 새 채팅에서 읽습니다.
- 사용자 캐릭터는 중복 없이 배정됩니다. 여유가 있을 때 한 명씩 카페에 와서 쉬고, 새 작업이 생기면 쉬던 캐릭터가 맡을 수 있습니다.
- 배경 SVG 용량 안에서 캐릭터 윤곽과 색을 더 선명하게 유지합니다. 휴식 동작에는 간식, 사진 촬영, 책 읽기 등을 추가했습니다.
- 현재 채팅에서 연결한 Codex가 책상에 도착하면 모니터 위에 `CODEX` 메모를 표시합니다.

## 0.10.1 — 2026-12-01

- 휴게실 원형 테이블을 조금 작게 하고 위로 올려 카운터·테이블·소파 사이 간격을 고르게 맞춤 (scene-8).

## 0.10.0 — 2026-12-01

- 위쪽 벽의 작은 창 2개와 그림을 6칸짜리 통창으로 교체, 창밖 도시 풍경을 넓게 이어서 그림.
- 책장·서류함을 창 아래 낮은 가구로 변경.
- 반복 그림 공유로 배경 SVG 크기 약 20% 감소 (최대 장면 128.5K → 120.4K자).

## 0.9.0 — 2026-12-01

- 탕비실 배치 변경: 냉장고를 카운터 왼쪽 끝(서버 옆)으로, 긴 6인 테이블을 3인용 원형 카페 테이블 2개로.
- 자리에 앉는 순간 몸이 살짝 튀던 문제 수정 (순간이동 검사 132 → 0).
- 장면 태그 scene-7.

## 0.8.5 — 2026-12-01

- 캐릭터 시트 파일이 없을 때 채팅에 안내 줄을 띄우지 않음 (없는 게 기본이라서).
- README 다듬기.

## 0.8.4 — 2026-12-01

- 채팅 글씨 뒤 반투명 막을 조금 더 진하게(불투명도 0.45 → 0.8, 흐림 2 → 4) 해서 글씨를 읽기 쉽게 함.
- README에 시간대별(아침·오후·노을·밤) 스크린샷 추가.

## 0.8.2 — 2026-12-01

- 사용자 캐릭터 시트를 홈 폴더의 `.claude/pixel-office/characters.png`에서 읽음 (PC마다 다른 고정 경로 제거).
- README·개발 노트·미리보기 그림을 토끼 사무실 기준으로 새로 씀. CI는 `claude plugin test`로 테스트.

## 0.8.1 — 2026-12-01

- 의자에 앉고 일어설 때 미끄러지는 전환을 없애고 자세가 바로 바뀌게 함. 걸어서 이동할 때 순간이동이 없는 건 그대로.

## 0.8.0 — 2026-12-01

- 당근을 네 입에 나눠 먹음: 한 입마다 짧아지고 부스러기가 떨어지며, 다 먹으면 흐뭇한 표정.
- Codex 토끼 수명주기 보강: 문장형 백그라운드 ID 인식, 결과가 안 온 Codex를 턴 종료 때 정리, 끝 신호가 빠진 서브에이전트 정리, PID 재조회, 여러 완료 알림 개별 처리.
- 수명주기·경로 테스트 70개 (`claude plugin test`).

## 0.7.1 — 2026-12-01

- `TaskStop`으로 멈춘 백그라운드 Codex 토끼가 퇴근하지 않던 문제 수정. 세션이 시작될 때 남은 Codex 토끼를 정리.

## 0.7.0 — 2026-12-01

- 걷는 중 목적지가 바뀌거나 앉고 설 때 순간이동하던 문제 수정 (공통 이동 계산 `motion.ts`, 등장 페이드).
- 쉬는 토끼의 당근 간식.
- 시간대별로 자세한 창밖: 새벽, 아침, 한낮, 오후, 노을, 저녁, 깊은 밤.

## 0.6.0 — 2026-12-01

- 캐릭터를 오리지널 토끼 8종으로 교체 (털빛 3종씩).
- 창밖과 조명이 PC 시계를 따름. 노을 17:30~18:00 고정, 18:00부터 밤.

## 0.5.0 — 2026-11-30

- 사용자 캐릭터 시트(PNG)를 읽어 캐릭터를 바꿀 수 있음.

## 0.4.0 ~ 0.4.2 — 2026-11-30

- 어두운 대리석 사무실과 벡터 툰 캐릭터로 다시 그림. 걷기를 부드럽게, 얼굴 수정.
- Codex가 일할 때 Codex 캐릭터가 출근. 다른 세션의 Codex는 프로세스 조회로 찾음.

## 0.3.3 — 2026-11-23

- App tools no longer walk to the globe because of "page", "tab" or "url" in their name: browsers go to the globe, then writing words (create, update, save, publish, send, write, edit, delete) win over reading, searching and web words. `notion-create-pages` types at the desk.
- Any MCP tool with "memory" in its name goes to the fridge; one that writes adds a sticky note.
- `Agent`, `SendMessage` and the task-list tools have stations of their own.
- The shell splitter and the memory-save check skip quoted text: `rg "a|b" src` is one command, `grep "=>" memory/notes.md` saves nothing.
- Tests for `world.ts` and a CI workflow (`deno test`, `claude plugin validate`).

## 0.3.2 — 2026-11-23

- The office's description names the models. New demo GIF.

## 0.3.1 — 2026-11-23

- Opus is a sharp IT guy with a short beard.

## 0.3.0 — 2026-11-23

- Each model family has its own look.

## 0.2.1 — 2026-11-23

- Walkers are drawn at the right depth all the way along a walk.

## 0.2.0 — 2026-11-23

- Claude opens the fridge when it reads or saves memory; each save is a sticky note.

## 0.1.0 — 2026-11-22

- First version: a pixel-art office behind the chat.

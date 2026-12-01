# 개발 노트

코드를 고치려는 사람을 위한 구조와 규칙 정리입니다. 사용법은 [README.md](README.md)를 보세요.

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `hooks/register.tsx` | 훅 모음: 도구 호출, 서브에이전트, 턴, 압축, Codex 수명주기, 배경 그리기 |
| `hooks/office/world.ts` | 토끼마다 어디로 가서 무엇을 할지 정하고, 그곳까지 걷는 경로를 계산 |
| `hooks/office/motion.ts` | 걷기·앉기 위치 계산. 그림과 테스트가 같은 계산을 씀 |
| `hooks/office/layout.ts` | 평면도: 통로, 책상, 스테이션, 좌석 |
| `hooks/office/scene.ts` | 한 장면을 애니메이션 SVG 하나로 그림 |
| `hooks/office/art.ts` | 대리석 사무실 가구·조명, 시간대별 CSS(`nightCss`) |
| `hooks/office/sky.ts` | 시간대별 창밖 풍경 |
| `hooks/office/bunny.ts` | 토끼 캐릭터 그림 |
| `hooks/office/casts.ts` | 모델별 캐릭터와 털빛 고르기 |
| `hooks/office/snack.ts` | 쉬는 토끼의 당근 간식 |
| `hooks/office/characters.ts`, `png.ts`, `sheet-layout.ts`, `sheet-reference.ts` | 사용자 캐릭터 시트(PNG) 읽기와 SVG 변환 |
| `hooks/*.test.ts` | `claude plugin test`로 도는 테스트 |
| `types/index.d.ts` | `$.state`에 보관하는 값의 형태 |

## 규칙

- **장면 태그**: `layout.ts`의 배치를 바꾸면 `register.tsx`의 `shape: 'scene-N'`도 올려서 예전 이동 경로를 버려야 합니다.
- **1초 tick**: 매초 도는 tick에서는 외부 프로세스를 부르지 않습니다. Codex 프로세스 조회는 세션 시작, 턴 종료, 완료 알림 때, 그리고 조회로 찾은 토끼가 있을 때만 60초마다 합니다.
- **시간 효과**: 창밖과 조명은 하루 86400초짜리 CSS 애니메이션에 자정 기준 음수 delay를 걸어 돌립니다. 그래서 장면이 바뀔 때만 배경을 다시 그려도 시간이 흐릅니다.
- **크기**: 한 장면 SVG는 약 105KB입니다. 그림을 더할 때는 기존 `<defs>`를 재사용하세요.

## 어디로 가는지 정하는 규칙 (`world.ts`)

1. 도구마다 행동이 정해집니다(`actForTool`). Bash는 첫 명령어로 검색·읽기·그 밖을 가립니다. PowerShell과 알 수 없는 도구는 "생각"으로 칩니다.
2. 도구가 여러 개 돌고 있으면 가장 최근 도구의 행동을 따릅니다.
3. 도구가 끝나도 2.5초(`LINGER_MS`)는 그 행동을 유지합니다.
4. 턴이 진행 중이면 책상에서 생각합니다. 턴이 끝나면 메인 토끼는 8초(`IDLE_MS`) 뒤에 쉬러 갑니다.
5. 끝난 서브에이전트는 2분(`REST_MS`) 쉬다가 퇴근합니다.
6. 스테이션에서는 최소 2초, 책상에서는 최소 1.2초 머뭅니다. 금방 끝난 도구라도 스테이션까지는 걸어갑니다.

## Codex 토끼 수명주기 (`register.tsx`)

- **입장**: `mcp__codex__*` 호출이나, 셸 명령의 `codex exec`를 보면 들어옵니다.
- **바로 실행한 경우**: 결과가 돌아오면 나갑니다. 결과 없이 턴이 끝나도 정리합니다.
- **백그라운드 실행**: 실행 결과에서 백그라운드 ID를 기억해 둡니다. ID는 `backgroundTaskId` 필드나 "Command running in background with ID: …" 문장에서 읽습니다. 완료 알림이 오거나 `TaskStop`으로 멈추면 나갑니다.
- **세션 시작(재로드 포함)**: 도구로 들어온 Codex 토끼를 모두 정리합니다. 그다음 프로세스를 조회해서, 실제로 돌고 있는 것만 `Codex (PID n)`으로 다시 들어옵니다.

## 캐릭터 시트

- 위치: `~/.claude/pixel-office/characters.png` (Windows는 `%USERPROFILE%\.claude\pixel-office\characters.png`), 세션 시작 때 한 번 읽음
- 720×1152 px 투명 PNG, 2 MiB 이하, 칸 72×96 px, 중심 x=36, 발 기준선 y=92
- 열: claude, plain, opus, fable, sonnet, haiku, codex, janitor, extra1, extra2
- 행: 정면 대기, 정면 걷기 A, 정면 걷기 B, 뒷면 대기, 뒷면 걷기 A, 뒷면 걷기 B, 오른쪽 대기, 오른쪽 걷기, 책상 타이핑(뒤), 휴식 착석(앞), 오른쪽 착석, 책 들기(앞)
- 왼쪽은 오른쪽을 뒤집어 씀. 기본 그림과 같은 열이나 빈 열은 기본 토끼, extra 열을 채우면 서브에이전트 모습에 추가

## 테스트

```bash
claude plugin validate .
claude plugin test .
```

`register.test.ts`(Codex·서브에이전트 수명주기)와 `office/world.test.ts`(행동·경로)를 돌립니다. 현재 70개 모두 통과합니다.

## 출시

1. `.claude-plugin/plugin.json`의 `version`을 올리고 `CHANGELOG.md`에 적습니다.
2. 같은 버전으로 `vX.Y.Z` 태그를 붙여 올리면, `Release` 워크플로가 태그와 버전이 맞는지 확인하고 GitHub 릴리스를 만듭니다.

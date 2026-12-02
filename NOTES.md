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

- 새 채팅을 시작할 때 `~/.claude/pixel-office/override-characters/` 폴더를 읽습니다. 이전 위치에 둔 `characters.png`는 이 폴더로 옮겨 쓸 수 있습니다.
- `characters.png`는 10열을 담는 720×1152 px 시트입니다. 각 열은 `claude`, `plain`, `opus`, `fable`, `sonnet`, `haiku`, `codex`, `janitor`, `extra1`, `extra2` 순입니다.
- 개별 시트는 72×1152 px입니다. 위 열 이름으로 저장하면 해당 시트의 그림을 교체하고, `new-character.png`처럼 새 이름으로 저장하면 전체 출연 후보에 추가됩니다. 이름은 영문 소문자로 시작하고, 영문 소문자·숫자·`-`·`_`를 쓸 수 있습니다.
- 둘 다 파일마다 2 MiB 이하의 투명 PNG입니다. 각 칸은 72×96 px, 중심 x=36, 발 기준선 y=92입니다.
- 행: 정면 대기, 정면 걷기 A, 정면 걷기 B, 뒷면 대기, 뒷면 걷기 A, 뒷면 걷기 B, 오른쪽 대기, 오른쪽 걷기, 책상 타이핑(뒤), 휴식 착석(앞), 오른쪽 착석, 책 들기(앞)
- 왼쪽 포즈는 오른쪽을 뒤집어 씁니다. 사용자 그림이 있는 모든 칸이 출연 후보가 됩니다. 빈 칸과 원래 토끼 그림은 후보에서 제외합니다.

같은 폴더의 선택 파일 `cast.json`도 세션 시작 때 읽습니다.

```json
{
  "motions": {
    "claude": ["bounce", "selfie", "snack"],
    "opus": ["read", "sip"],
    "new-character": []
  }
}
```

- `motions` 키는 시트의 열 이름 또는 개별 PNG에서 확장자를 뺀 이름입니다. 한 캐릭터에 최대 네 동작을 순서대로 지정할 수 있습니다. `[]`는 전용 휴식 동작을 끕니다.
- 지원 동작은 `bounce`, `phone`, `selfie`, `snack`, `makeup`, `stretch`, `sulk`, `camera`, `shy`, `sip`, `craft`, `peek`, `read`, `review`, `sing`, `doze`, `chat`, `share`입니다. 모션은 캐릭터 자세와 소품을 조합합니다.
- Claude, 서브에이전트, Codex, 청소부가 같은 출연 목록을 공유합니다. 외형은 한 번 배정하면 자리를 옮겨도 그대로입니다.
- 설정이 없거나 해당 열의 동작 설정을 읽을 수 없으면 사용자 캐릭터는 기지개와 음료 동작을 사용합니다. 기본 토끼는 당근 동작을 사용합니다.

## 테스트

```bash
claude plugin validate .
claude plugin test .
```

`register.test.ts`(Codex·서브에이전트 수명주기), `office/world.test.ts`(행동·경로), `office/characters.test.ts`(캐릭터 렌더링 용량과 화질 배정)를 실행합니다.

## 출시

1. `.claude-plugin/plugin.json`의 `version`을 올리고 `CHANGELOG.md`에 적습니다.
2. 같은 버전으로 `vX.Y.Z` 태그를 붙여 올리면, `Release` 워크플로가 태그와 버전이 맞는지 확인하고 GitHub 릴리스를 만듭니다.

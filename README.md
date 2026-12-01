# 토끼 사무실 (pixel-office-codex)

Claude 데스크톱 앱 채팅 뒤에 사무실 배경을 깔아 주는 테마

<img src="docs/preview.png" width="100%" alt="어두운 대리석 사무실에서 토끼들이 일하고 쉬는 모습">

- Claude 작업에 따라 토끼가 사무실 안을 이동
- 채팅 글씨가 잘 보이도록 어두운 대리석 톤
- [spaut33/claude-pixel-office](https://github.com/spaut33/claude-pixel-office) 기반, 캐릭터는 모두 토끼로 새로 그림

## 실제 화면

- 글씨 뒤는 어둡고 흐리게, 양옆으로 사무실 표시

<img src="docs/chat.png" width="100%" alt="데스크톱 앱 채팅 화면 뒤로 토끼 사무실이 보이는 모습">

## 창밖 풍경

- PC 시계에 맞춰 아침, 낮, 노을, 밤으로 변경
- 노을은 17:30~18:00 고정 (퇴근 시간 확인용)

<img src="docs/times.png" width="100%" alt="아침 8시, 오후 2시, 노을 5시 45분, 밤 9시 사무실">

## 토끼들

| 누구 | 모습 |
| --- | --- |
| Claude | 크림색, 주황 앞치마 |
| Codex | 흰회색, 한쪽 귀가 접힘, 초록 후드 |
| Opus | 초코색, 안경 |
| Fable | 분홍베이지, 귀에 꽃 |
| Sonnet | 회색, 헤드폰 |
| Haiku | 꼬마 흰토끼, 분홍 앞치마 |
| 그 밖의 모델 | 연갈색, 파란 멜빵 |
| 청소부 | 황갈색, 모자와 대걸레 |

## 토끼가 가는 곳

| Claude가 하는 일 | 토끼 위치 |
| --- | --- |
| 파일 수정 | 책상에서 타이핑 |
| 검색 (grep, find 등) | 서류함 |
| 파일 읽기 | 책장 |
| 그 밖의 셸 명령 | 서버 랙 |
| 웹 검색 | 지구본 |
| 메모리 읽기/저장 | 냉장고 |
| 작업 끝 | 소파에서 휴식 |

- 벽 보드에 컨텍스트 사용량 표시
- 컨텍스트가 찰수록 책상에 종이가 쌓임, 대화 압축 시 청소부 토끼가 정리

## 설치

- 데스크톱 앱: 프롬프트 옆 **+** → Plugins → Add marketplace에 `alsnek01/pixel-office-codex` 입력 → Add plugin
- 터미널:

```bash
claude plugin install pixel-office-codex --marketplace alsnek01/pixel-office-codex
```

- 새 채팅부터 적용
- 원본 pixel-office와 동시에 켜면 배경이 겹치므로 하나만 사용

## 내 캐릭터로 바꾸기

- `~/.claude/pixel-office/characters.png`에 캐릭터 시트를 두면 토끼 대신 사용
- 시트 규격은 [NOTES.md](NOTES.md) 참고
- 파일이 없으면 기본 토끼

## 참고

- 인터넷 연결 사용 안 함, 읽는 파일은 캐릭터 시트 하나
- 다른 창의 Codex 확인을 위해 세션 시작 시 PowerShell로 프로세스 목록 1회 조회
- Claude Code 2.1.330에서 제작

## 라이선스

[MIT](LICENSE) (원본 라이선스 유지)

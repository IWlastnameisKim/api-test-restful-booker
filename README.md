# api-test-restful-booker

Postman과 Newman으로 구성한 REST API 테스트 프로젝트입니다.
공개 연습용 API인 [Restful-booker](https://restful-booker.herokuapp.com/apidoc/index.html)를 대상으로 정상 흐름 검증과 회귀 테스트를 작성하고, 터미널에서 실행해 HTML 리포트를 생성합니다.

## 목적

- REST API의 요청·응답 구조, 상태 코드, 인증 방식을 직접 다루며 API 테스트를 학습
- 탐색적 테스트로 찾은 결함을 **회귀 테스트**로 자동화
- 입력값 케이스를 데이터 파일로 분리해, 요청 하나로 여러 케이스를 반복 실행하는 **데이터 기반 테스트** 구성 (예약 생성 `POST`, 부분 수정 `PATCH`)
- GUI(Postman 앱) 없이 파일과 명령어만으로 실행되는 구조를 만들어, **폐쇄망·CI 환경**에서도 동일하게 실행할 수 있도록 구성

## 테스트 대상

| 항목 | 내용 |
| --- | --- |
| API | Restful-booker (호텔 예약 CRUD API) |
| 특징 | 토큰 인증, 생성·조회·수정·삭제 제공. 학습용으로 의도적인 결함이 포함됨 |
| 데이터 | 10분마다 초기 상태로 리셋 |

## 기술 스택

- **Postman**: 요청 작성, 테스트 스크립트(JavaScript), Environment 변수, Collection Runner
- **Newman**: Postman 컬렉션을 터미널에서 실행
- **newman-reporter-htmlextra**: HTML 리포트 생성
- **Node.js / npm**
- **GitHub Actions**: push 시 자동 실행, 리포트 보관
- **Dependabot**: npm 패키지·액션 버전 업데이트 PR 자동 생성

## 프로젝트 구조

```
api-test-restful-booker/
 ├─ .github/
 │   ├─ workflows/
 │   │   ├─ api-test.yml                         # CI: smoke / regression / data / data-patch job (공용 서버)
 │   │   └─ service-tests.yml                    # CI: 08·09·10 (로컬 서버 4개, 서비스 레포 push에서도 실행)
 │   └─ dependabot.yml                           # 의존성 업데이트 설정
 ├─ collections/
 │   └─ Restful-booker.postman_collection.json   # 요청과 테스트 스크립트
 ├─ data/                                        # 케이스 원본 (id, case, purpose, expectedStatus, knownIssue, note, body)
 │   ├─ booking-cases.json                       # POST 데이터 기반 테스트 입력값 (16행)
 │   ├─ patch-cases.json                         # PATCH 데이터 기반 테스트 입력값 (37행)
 │   ├─ service-cases.json                       # reservation-service 입력 검증 케이스 (60행, 09 폴더용)
 │   ├─ regression-known-issues.json             # regression의 알려진 결함 태그 목록
 │   └─ defects.json                             # 결함 목록 (테스트 케이스 문서의 결함목록 시트 원본)
 ├─ env/
 │   ├─ restful-booker.postman_environment.json  # 공용 서버: baseUrl, username, password, token, bookingid
 │   └─ restful-booker-local.postman_environment.json  # 로컬 구성: baseUrl(3001), serviceUrl(3002), relayUrl(3101), caseServiceUrl(3102) (08·09·10 폴더용)
 ├─ mocks/
 │   └─ booking-relay.js                         # 예약 API 중계 서버: 호출을 기록하면서 예약 API로 전달, 장애 걸기 (09·10 폴더용)
 ├─ docs/
 │   └─ Restful-booker_API_테스트케이스.xlsx       # 테스트 케이스 문서 (템플릿 + 데이터셋, 현황, 결함목록)
 ├─ scripts/
 │   ├─ check-known-issues.js                    # 실행 결과를 알려진 결함과 비교해 새 실패만 실패로 판정 (실패는 재실행해 환경 문제 구분)
 │   └─ build-testcase-doc.js                    # 데이터 파일 + JSON 리포트로 테스트 케이스 문서(xlsx) 생성
 ├─ reports/                                     # 실행 시 생성되는 HTML·JSON 리포트 (Git 제외)
 ├─ package.json
 └─ README.md
```

## 컬렉션 구성

요청은 폴더 순서대로 실행되며, 앞 단계에서 저장한 값을 다음 단계가 사용합니다.

| 폴더 | 역할 | 내용 |
| --- | --- | --- |
| 01-Setup | 테스트 준비 | 토큰 발급, 예약 생성 후 `token`·`bookingid`를 Environment에 자동 저장 |
| 02-Flow | 정상 흐름 검증 | 예약 조회 → 수정 → 재조회로 변경 내용이 실제 저장됐는지 확인 |
| 03-Regression | 회귀 테스트 | 데이터 기반으로 표현할 수 없는 결함 4건(Bug-1 인증 실패, Bug-4 토큰 없음, Bug-8·9 조회 조건). 입력값 결함은 06·07 데이터 케이스가 맡음 |
| 04-CleanUp | 정리와 삭제 검증 | 예약 삭제 → 삭제 후 조회(404) |
| 05-Regression-Delete | 회귀 테스트 | 이미 삭제된 예약 재삭제(Bug-11). 삭제 이후에 실행되어야 해서 CleanUp 뒤에 위치 |
| 06-Data-Driven | 데이터 기반 테스트 | `POST /booking` 요청 1개를 `data/booking-cases.json`의 행 수만큼 반복 |
| 07-Data-Driven-Patch | 데이터 기반 테스트 | 토큰 발급 → 예약 생성 → `PATCH` → 재조회 → 삭제 5개 요청을 `data/patch-cases.json`의 행 수만큼 반복 |
| 08-Service-Chain | 서버 간 통신 테스트 | [reservation-service](https://github.com/IWlastnameisKim/reservation-service)를 호출하고, 서비스가 예약 API에 값을 제대로 전달했는지 예약 API를 직접 조회해 필드 매핑대로 확인 |
| 09-Service-Cases | 서비스 입력 검증 데이터 기반 테스트 | 기록 초기화 → 서비스 예약 요청 → 호출 기록 확인 → 교차 검증 → 정리 5개 요청을 `data/service-cases.json`의 행 수만큼 반복. 거절(400)이면 예약 API 호출 0건, 생성(201)이면 1건과 저장값을 확인 |
| 10-Booking-API-Faults | 예약 API 장애 테스트 | 중계 서버로 예약 API 장애(500 응답, 연결 끊김, 지연)를 걸고 서비스가 502·503·504로 응답하는지 확인. 4케이스, 데이터 파일 없음 |

### 실행 그룹

폴더를 조합해 목적별로 나누어 실행합니다. smoke와 regression은 모두 `01-Setup`을 포함하는데, Newman은 매번 빈 `token`·`bookingid`에서 시작하기 때문입니다. 07 폴더는 자체적으로 토큰 발급과 예약 생성을 포함합니다.

| 그룹 | 폴더 | 목적 | 실패 시 |
| --- | --- | --- | --- |
| smoke | 01-Setup, 02-Flow, 04-CleanUp | 정상 기능 동작 확인 | 파이프라인 실패 (진짜 문제) |
| regression | 01-Setup, 03-Regression, 04-CleanUp, 05-Regression-Delete | 알려진 결함 추적 | 새 실패만 파이프라인 실패 (알려진 결함은 `data/regression-known-issues.json` 기준) |
| data | 06-Data-Driven + `data/booking-cases.json` | 생성 입력값 검증 케이스 반복 | 새 실패만 파이프라인 실패 (알려진 결함은 기록) |
| data-patch | 07-Data-Driven-Patch + `data/patch-cases.json` | 부분 수정 입력값 검증과 저장 결과 확인 | 새 실패만 파이프라인 실패 (알려진 결함은 기록) |
| service | 08-Service-Chain | 서버 간 통신 정상 흐름 (로컬 구성) | 새 실패가 있으면 실패. CI: `service-tests.yml` |
| service-cases | 09-Service-Cases + `data/service-cases.json` | 서비스 입력 검증과 예약 API 호출 여부 (로컬 구성 + 중계 서버) | 새 실패만 실패 (알려진 결함은 기록). CI: `service-tests.yml` |
| service-faults | 10-Booking-API-Faults | 예약 API 장애 시 서비스의 오류 응답 (로컬 구성 + 중계 서버, 서비스 제한 시간 1초) | 새 실패가 있으면 실패. CI: `service-tests.yml` |

## 데이터 기반 테스트: 예약 생성 (06)

같은 요청에 입력값만 다른 케이스는 요청을 복제하지 않고, **요청 1개 + 데이터 파일**로 관리합니다. 케이스를 추가할 때는 Postman을 열거나 컬렉션을 다시 내보낼 필요 없이 데이터 파일에 한 행만 추가합니다.

### 데이터 파일

`data/booking-cases.json`의 한 행이 테스트 케이스 하나입니다.

```json
{
  "id": "BKG-POST-009",
  "case": "depositpaid 문자열 false값",
  "purpose": "boolean 필드에 문자열 \"false\"를 보내면 거절되는지 확인",
  "expectedStatus": 400,
  "body": {
    "firstname": "Kim", "lastname": "QA9", "totalprice": 990, "depositpaid": "false",
    "bookingdates": { "checkin": "2026-10-20", "checkout": "2026-11-01" },
    "additionalneeds": "brunch & liquor"
  }
}
```

| 필드 | 역할 |
| --- | --- |
| `id` | 케이스 고유 ID (`BKG-POST-nnn`, `BKG-PATCH-nnn`). 테스트 케이스 문서의 ID와 같음 |
| `case` | 케이스 이름. 테스트 결과에 표시 |
| `purpose` | 테스트 목적. 테스트 케이스 문서의 "테스트 목적"과 같음 |
| `expectedStatus` | 기대 상태 코드 (명세 기준) |
| `knownIssue` | 현재 실패하는 알려진 결함의 ID (예: `Bug-2`, `P-5`). 결함이 없는 행에는 넣지 않음 |
| `note` | 비고 (선택). 테스트 케이스 문서의 비고 칸에 표시 |
| `body` | 보낼 요청 바디 전체 |

- CSV가 아닌 **JSON**을 쓰는 이유: 숫자(`990`), 문자열(`"9ㅁ90"`), boolean(`true`), 필드 누락을 타입 그대로 표현하기 위해
- `body`를 통째로 두는 이유: `{{변수}}` 치환은 값을 글자로 끼워 넣어 문자열의 따옴표가 사라짐. Before request 스크립트에서 `JSON.stringify(body)`로 타입을 보존한 JSON을 만들어 요청 바디(`{{requestBody}}`)에 넣음
- `lastname`을 케이스마다 다르게 두어(`QA1`~`QA16`) 서버에 저장된 예약이 어느 케이스에서 생성됐는지 추적
- **정상 케이스를 대조군으로 포함**: 정상 생성부터 실패하면 서버 결함이 아니라 데이터·요청·환경 문제로 판단

### 케이스

| ID | 케이스 | 입력 | 기대 |
| --- | --- | --- | --- |
| POST-001 | 정상 생성 | 모든 값 정상 | 200 |
| POST-002 | [경계] 가격 1 (양수) | `totalprice: 1` | 200 |
| POST-010 | [경계] 가격 0 | `totalprice: 0` | 200 |
| POST-003 | [경계] 가격 -1 (음수) | `totalprice: -1` | 400 |
| POST-004 | 가격에 문자열 포함 | `totalprice: "9ㅁ90"` | 400 |
| POST-005 | first name 누락 | `firstname` 없음 | 400 |
| POST-011 | [경계] 1박 | checkout = checkin + 1일 | 200 |
| POST-006 | [경계] 0박 | checkout = checkin | 400 |
| POST-007 | 체크인 형식 오류 | `checkin: "26th Oct 2026"` | 400 |
| POST-013 | [경계] 윤년 2월 29일 | `2028-02-29` | 200 |
| POST-014 | [경계] 평년 2월 29일 | `2026-02-29` | 400 |
| POST-012 | [경계] firstname 1글자 | `firstname: "A"` | 200 |
| POST-015 | [경계] firstname 빈 문자열 | `firstname: ""` | 400 |
| POST-008 | depositpaid 문자열 | `depositpaid: "true"` | 400 |
| POST-009 | depositpaid 문자열 false | `depositpaid: "false"` | 400 |
| POST-016 | depositpaid 빈 문자열 | `depositpaid: ""` | 400 |

### 스크립트

- Before request: `pm.iterationData.get("body")`로 현재 행의 body를 꺼내 `JSON.stringify` 후 변수로 저장. 데이터 파일 없이 실행되면 안내 메시지 출력
- After response: 현재 행의 `case`·`expectedStatus`로 판정하고, 기대와 다르면 보낸 body와 응답 전체(저장된 값)를 기록

## 데이터 기반 테스트: 부분 수정 (07)

`PATCH /booking/{id}`는 보낸 필드만 수정하는 요청이라, 상태 코드만으로는 결과를 판단할 수 없습니다. 그래서 행마다 **새 예약을 만들고, 수정하고, 다시 조회해 원본과 비교**합니다.

### 한 행의 실행 순서

| 순서 | 요청 | 하는 일 |
| --- | --- | --- |
| 1 | `POST /auth` | 토큰 발급 → `token`을 Environment에 저장 |
| 2 | `POST /booking` | 고정 body로 예약 생성 → `bookingid`는 Environment, 응답의 `booking`은 원본(`originalBooking`)으로 variables에 저장 |
| 3 | `PATCH /booking/{{bookingid}}` | 현재 행의 `body`를 `JSON.stringify`해 `{{requestBody}}`로 전송, `expectedStatus`로 판정 |
| 4 | `GET /booking/{{bookingid}}` | 재조회해 실제 저장값을 기대값과 비교 |
| 5 | `DELETE /booking/{{bookingid}}` | 행마다 만든 예약을 삭제해 테스트 데이터를 남기지 않음 |

### 재조회 판정

- 기대 200: 원본에 보낸 필드를 덮어쓴 값과 실제 저장값이 같아야 함. `bookingdates`는 안쪽 필드까지 합쳐서 비교 (`checkin`만 보내면 `checkout`은 원본 유지)
- 기대 400: 거절돼야 할 요청이므로 실제 저장값이 원본과 같아야 함

### 설계 포인트

- **행마다 새 예약 생성**: 앞 행의 수정 결과가 다음 행에 영향을 주지 않아 원복 요청이 필요 없음
- **원본은 응답에서 저장**: 요청 body가 아니라 서버가 실제로 저장한 값(`booking`)을 기준으로 비교
- **저장소 구분**: URL·헤더에 들어가는 `token`·`bookingid`는 Environment, 비교용 `originalBooking`·`requestBody`는 이번 실행 동안만 쓰는 variables
- **이전 행 값 차단**: variables는 행이 바뀌어도 남으므로, 예약 생성 전에 `originalBooking`을 지워 생성 실패 시 이전 행 원본과 비교하지 않도록 함

### 케이스 (37행)

| 분류 | 행 수 | 내용 | 기대 |
| --- | --- | --- | --- |
| 전체 수정 | 2 | 모든 필드 정상 값으로 수정 | 200 |
| 단일 필드 수정 | 7 | firstname, lastname, totalprice(8990, 경계 1), depositpaid(원본 false → true), bookingdates, additionalneeds | 200 |
| 경계값 | 4 | 가격 0, 1박, firstname 1글자, 윤년 2월 29일 | 200 |
| 타입 오류 | 10 | 이름에 숫자·boolean, 가격에 문자열, depositpaid에 문자열(true, false, 빈 문자열)·숫자, bookingdates에 문자열, additionalneeds에 숫자 | 400 |
| 경계값 (무효) | 3 | 가격 -1, 0박, 평년 2월 29일 | 400 |
| 날짜 | 5 | checkout만 보내 기존 checkin보다 이전, 형식 오류 2종, 13월, 빈 문자열 | 400 |
| 추가 | 6 | checkin만 수정(200), 빈 body, null, 빈 문자열 이름, 대문자 필드명, 정의되지 않은 필드 | 400 |

BKG-PATCH-020(가격 -990)은 음수 분할에서 경계값(-1)과 중복이라 제거했고, ID는 재사용하지 않습니다.

### 경계값 설계

동등 분할의 대표값 대신 **분할의 경계에 맞닿은 값**만 남겼습니다.

| 대상 | 종류 | 분할 | 경계값 (기대) |
| --- | --- | --- | --- |
| totalprice | 단일 필드 | 음수 / 0 / 양수 | -1 (400), 0 (200), 1 (200) |
| 숙박 기간 (checkout − checkin) | 필드 간 관계 | 무효(≤ 0일) / 유효(> 0일) | 0박 (400), 1박 (200) |
| checkin 날짜 유효성 | 단일 필드 | 없는 날 / 있는 날 | 평년 2월 29일 (400), 윤년 2월 29일 (200) |
| firstname 길이 | 단일 필드 | 빈 문자열 / 1글자 이상 | `""` (400), `"A"` (200) |

- 가격 0(무료)은 유효로, 숙박 기간은 `checkout > checkin`(최소 1박)만 유효로, 빈 이름은 무효로 정했습니다. 명세에 없는 규칙이라 결정 내용을 기록해 둡니다.
- 경계 바로 바깥 값(-1, 0박)도 그대로 저장되어, 서버에 경계 검증 자체가 없음을 확인했습니다.

## 서버 간 통신 테스트 (08)

서비스가 다른 서비스를 호출하는 구조(e-커머스의 주문 → 재고처럼)를 테스트합니다. 테스트 대상으로 별도 레포의 [reservation-service](https://github.com/IWlastnameisKim/reservation-service)를 사용합니다. 이 서비스는 예약 요청을 받아 검증·변환한 뒤 Restful-booker(예약 API)를 호출합니다.

```
테스트 ── {{serviceUrl}} ──→ reservation-service (3002) ──→ 예약 API (3001)
   └──── {{baseUrl}} ──────────────────────────────────→ 예약 API (3001)   교차 검증
```

### 왜 예약 API를 직접 조회하나

테스트는 서비스만 호출합니다. 그런데 서비스 응답(201, 보낸 값과 같은 body)만 보면, 서비스가 예약 API에 값을 잘못 넘기고 응답만 그럴듯하게 만든 경우를 잡을 수 없습니다. 그래서 **서비스를 거치지 않고 예약 API를 직접 조회해(교차 검증) 실제로 저장된 값을 필드 매핑대로 비교**합니다. 07에서 PATCH 뒤 재조회한 것과 같은 원리입니다.

| reservation-service | 예약 API |
| --- | --- |
| `reservationId` | `bookingid` |
| `guest.firstName` / `guest.lastName` | `firstname` / `lastname` |
| `stay.checkIn` / `stay.checkOut` | `bookingdates.checkin` / `bookingdates.checkout` |
| `price` | `totalprice` |
| `deposit` | `depositpaid` |
| `request` (선택) | `additionalneeds` |

### 요청 흐름

| 순서 | 요청 | 확인 | 상태 |
| --- | --- | --- | --- |
| ① 예약 생성 | `POST {{serviceUrl}}/reservations` | 201, 응답 스키마(`schema.reservation`), 응답이 보낸 값과 같음. `reservationId`·보낸 body 저장 | 완료 |
| ② 예약 API 확인 | `GET {{baseUrl}}/booking/{{reservationId}}` | 200, 보낸 값이 필드 매핑 7개대로 저장됐는지 (필드마다 테스트 1개) | 완료 |
| ③ 검색으로 찾기 | `GET {{baseUrl}}/booking?lastname={{marker}}` | 200, ①이 `lastName`에 넣은 고유값으로 검색하면 ①의 예약이 나오고 정확히 1건인지 | 완료 |
| ④ 서비스로 조회 | `GET {{serviceUrl}}/reservations/{{reservationId}}` | 200, 응답 스키마 | 완료 |

### 설계 포인트

- **같은 예약 API를 봐야 함**: 교차 검증의 `baseUrl`은 서비스가 호출하는 예약 API와 같은 주소여야 합니다. 그래서 공용 서버용 Environment와 별도로 로컬 구성용 `restful-booker-local`(baseUrl 3001, serviceUrl 3002)을 둡니다. 기존 Environment에는 `serviceUrl`이 없어서, 잘못 고르면 요청이 바로 실패합니다.
- **스키마는 서비스별로**: 같은 예약 데이터라도 서비스마다 모양이 다르므로 `schema.reservation`을 따로 정의했습니다. 이름·날짜 조각(`name`, `guest`, `stay`)을 나눠 조립하고, 기존 날짜 규칙(`date`)을 재사용합니다. `status`는 명세의 상태 값 목록(`enum`), `request`는 선택 필드라 `required`에서 제외합니다.
- **매핑표를 한 번만 적고 반복**: ②는 `[이름표, 보낸 값, 저장된 값]` 행을 모은 표(`fields`)를 만들고, 같은 표로 비교 로그와 필드별 테스트를 함께 만듭니다. 값을 한 곳에만 적으니 로그와 검사가 어긋나지 않고, 필드마다 테스트가 따로라 틀린 필드가 모두 보입니다(`pm.test` 하나에 `pm.expect`를 여러 개 두면 첫 실패에서 멈춤). 이름표는 테스트 이름과 실패 메시지에 쓰여 어느 매핑이 틀렸는지 바로 알 수 있습니다.

  ```
  [교차] 보낸 값 / 저장된 값
    guest.firstName → firstname: 보냄 "InWon" / 저장 "InWon"
  ✗ price → totalprice: 보냄 50000 / 저장 5000        ← 다르게 저장되면 ✗ 표시
  ```

- **선택 필드는 두 경우 모두 확인**: `request`를 보내지 않으면 서비스는 `additionalneeds`를 보내지 않아야 하므로, 기대값은 `undefined`끼리 같음입니다. 조건문 없이 같은 행으로 두 경우를 판정하지만, 필드 이름에 오타가 있으면 "안 보낸 경우"에서는 `undefined`끼리 같아 통과해 버립니다. 그래서 `request`가 있는 body와 없는 body로 각각 실행해 확인했습니다.
- **변수 이름 규칙**: 같은 데이터가 한 스크립트에서 두 형태로 쓰일 때는 형태를 이름에 붙입니다(`sentString`: 보낸 body 문자열, `sentObject`: 객체). 요청과 응답이 함께 나오는 스크립트에서는 `body` 대신 `res`(받은 응답), `saved`(예약 API에 저장된 값)처럼 출처가 드러나게 짓습니다. 다른 요청으로 넘기는 값은 Postman 변수 `sentReservation`에 문자열로 담습니다.
- **고유값으로 검색 (③)**: ①의 Before request가 실행마다 고유값(`marker = SVC-<시각>`)을 만들고 body의 `lastName`에 넣습니다(`{{marker}}`). ①은 `pm.variables.replaceIn`으로 치환된 body를 저장하므로 ②의 비교에도 실제 값이 쓰입니다. ③은 이 값으로 예약 API를 검색해 결과의 `bookingid` 목록에 `reservationId`가 있는지, 정확히 1건인지 확인합니다. 건수까지 보는 이유는 검색 조건이 무시되고 전체 목록이 와도 "포함됨"은 통과하기 때문입니다. 변수에서 꺼낸 id는 문자열일 수 있어 숫자로 맞춰 비교합니다.
- **검색이 "없음"도 잡는지 확인**: ①의 `lastName`을 고유값이 아닌 값으로 바꿔 실행하면, ②는 통과(보낸 대로 저장됨)하고 ③은 `expected [] to include ...`로 실패했습니다. 고유값이 저장되면 찾아지고, 저장되지 않으면 0건이라는 두 방향을 모두 확인한 것입니다.
- **"호출하지 않았다"의 확인은 09에서**: 처음에는 거절 요청에 고유값을 넣고 검색해 0건인지 보려 했지만, 이름 필드가 없는 케이스(모든 필드 누락, body 없음 등)는 고유값을 넣을 곳이 없어 확인할 수 없습니다. 그래서 09에서는 검색 대신 호출을 기록하는 중계 서버로 모든 케이스를 같은 방법으로 확인합니다.

### 실행

예약 API와 reservation-service를 먼저 띄운 뒤 실행합니다. CI에서는 `service-tests.yml`이 서버를 띄워 09·10과 함께 실행합니다.

```bash
# 터미널 1: 예약 API
cd ~/Desktop/restful-booker && npm start

# 터미널 2: reservation-service (.env 설정은 서비스 README 참고)
cd ~/Desktop/reservation-service && npm start

# 터미널 3: 테스트
npm run test:service
```

## 서비스 케이스 테스트 (09)

reservation-service의 입력 검증을 06·07과 같은 데이터 기반 구조(데이터 파일 + Newman `-d` + `check-known-issues.js` 행 단위 판정)로 테스트합니다. 서비스 응답만 보지 않고, **예약 API 쪽에서 실제로 무슨 일이 일어났는지**까지 확인합니다.

| 서비스 응답 | 예약 API 쪽에서 확인할 것 |
| --- | --- |
| 201 | 예약 API 호출이 정확히 1건(`POST /booking`)이고, 보낸 값이 필드 매핑대로 저장됐는지 (08 ②의 매핑표 방식) |
| 400 | 예약 API로 **요청이 하나도 가지 않았는지** (호출 0건) |

### 중계 서버로 "호출하지 않음" 확인

"호출하지 않았다"는 응답에 나타나지 않습니다. 08처럼 고유값을 검색하는 방법은 이름 필드가 없는 케이스(모든 필드 누락, body 없음, JSON 아님)에 쓸 수 없어서, 서비스와 예약 API 사이에 **호출을 기록하면서 그대로 전달하는 중계 서버**(`mocks/booking-relay.js`)를 둡니다.

```
테스트 ── {{caseServiceUrl}} ──→ reservation-service (케이스용, 3102) ──→ 중계 서버 (3101) ──→ 예약 API (3001)
   │                                                                     └ 호출 기록
   ├──── {{relayUrl}}/_relay/calls ─→ 중계 서버: 기록 조회·초기화
   └──── {{baseUrl}} ────────────────────────────────────────────────────────────────→ 예약 API (3001)   교차 검증
```

- **서비스 코드는 그대로**: 같은 reservation-service를 `BOOKING_API_URL`만 중계 서버 주소로 바꿔 하나 더 띄웁니다(실행할 때 붙인 환경변수가 `.env`보다 우선). 08용 서비스(3002)는 그대로 둡니다.
- **중계 서버는 테스트 도구**라 이 레포에 둡니다. Node.js 기본 모듈만 쓰고, 예약 API 경로와 겹치지 않는 `/_relay/calls`로 기록을 조회(`GET`)·초기화(`DELETE`)합니다. 기록에는 method, path, 서비스가 보낸 body, 예약 API의 응답 상태가 남습니다.
- **기록 방식부터 증명**: 데이터 첫 행(SVC-CASE-001)은 정상 요청으로 기록 1건을 확인합니다. 기록이 동작한다는 것이 확인돼야 400 행의 "0건"을 미호출의 근거로 쓸 수 있습니다(08 ③에서 검색이 정상 예약을 찾는지 먼저 확인한 것과 같은 이유). 초기화가 동작하지 않으면 다음 400 행에서 기록이 남아 실패로 드러납니다.
- **교차 검증은 예약 API를 직접**: 중계 서버는 3001로 그대로 전달하므로, `baseUrl`(3001)을 조회하면 서비스가 저장한 것과 같은 데이터를 봅니다.

### 한 행의 실행 순서

| 순서 | 요청 | 하는 일 | 판정 |
| --- | --- | --- | --- |
| 1 | 기록 초기화 `DELETE {{relayUrl}}/_relay/calls` | 이전 행의 호출 기록과 `reservationId`를 지움 | 준비 |
| 2 | 서비스 예약 요청 `POST {{caseServiceUrl}}/reservations` | 행의 body를 보내고 상태 코드, 400이면 오류 `field`, 201이면 스키마와 응답 값 확인 | 대상 |
| 3 | 호출 기록 확인 `GET {{relayUrl}}/_relay/calls` | 201이면 `["POST /booking"]`, 400이면 `[]` | 대상 |
| 4 | 예약 API 교차 검증 `GET {{baseUrl}}/booking/{{reservationId}}` | 필드 매핑 7개 비교 (201 행만, 400 행은 건너뜀) | 대상 |
| 5 | 예약 정리 `DELETE {{caseServiceUrl}}/reservations/{{reservationId}}` | 만든 예약 삭제 (예약이 생긴 행만) | 준비 |

`--targets "서비스 예약 요청,호출 기록 확인,예약 API 교차 검증"`으로 판정 대상을 정해, 기록 초기화나 정리가 실패하면 결함이 아니라 SETUP_FAIL로 봅니다. 건너뛰는 요청은 Before request에서 `pm.execution.skipRequest()`로 처리합니다.

### 데이터 파일

`data/service-cases.json`의 한 행이 케이스 하나입니다. 06·07의 필드에 세 가지를 더했습니다.

| 필드 | 역할 |
| --- | --- |
| `expectedField` | 400 행에서 응답의 `field`가 가리켜야 할 필드. **비어 있으면 응답에 `field`가 없어야 함** (JSON 아님 = `INVALID_JSON`) |
| `rawBody` | body를 JSON으로 만들지 않고 글자 그대로 보냄. JSON이 아닌 값(`guest=InWon`)과 body 없음(`""`)에 사용. 없으면 `body`를 `JSON.stringify`해서 보냄 |
| `expectedBody` | 201 행에서 서비스 응답과 예약 API 저장값의 기대값. 저장 과정에서 값이 바뀌는 것이 정상인 행에만 둠. 없으면 보낸 `body`가 기대값. 현재 사용하는 행은 없음(019가 공백 불허로 바뀌며 제거) |

- 서비스는 검증 규칙을 위에서부터 확인해 **처음 걸린 오류 하나만** 알려 주므로, `expectedField`도 그 순서대로 정합니다. `guest`, `stay`처럼 상위 객체가 없으면 첫 하위 필드(`guest.firstName`, `stay.checkIn`)에서 걸립니다.
- 오류 종류(`error`) 칸은 두지 않았습니다. 상태 코드와 `field`의 유무로 `VALIDATION_ERROR`와 `INVALID_JSON`이 구분됩니다.
- `lastName`을 `Case001`~처럼 케이스마다 다르게 두어, 예약 API에 저장된 예약이 어느 케이스에서 생겼는지 추적합니다.

### 케이스 (60행)

기대값의 근거는 reservation-service README의 "검증 규칙"과 "오류 응답"입니다.

| 분류 | 행 수 | 내용 | 기대 |
| --- | --- | --- | --- |
| 정상 대조군 | 1 | 모든 필드 정상 (중계 기록 1건 증명) | 201 |
| 필드 누락 | 10 | 필수 8개(`guest`, `guest.firstName`, `guest.lastName`, `stay`, `stay.checkIn`, `stay.checkOut`, `price`, `deposit`) 하나씩 400, 선택 필드 `request` 누락 201, 모든 필드 누락(`{}`) 400 | 400 / 201 |
| 이름 | 10 | 1글자 201, 빈 문자열·공백만·숫자·null·guest가 문자열·guest null 400, lastName 빈 문자열·null 400 | 201 / 400 |
| 이름 공백 | 7 | firstName 앞뒤·앞만·뒤만·중간(`"In Won"`)·탭, lastName 앞뒤·중간(`"Van Dyke"`) 공백 400 (S-1, 수정됨) | 400 |
| 숙박 기간·날짜 | 12 | 1박·윤년 2월 29일 201, 0박·날짜 역전·평년 2월 29일·`2026/12/01`·13월·빈 문자열·숫자 400, stay·checkIn·checkOut null 400 | 201 / 400 |
| 가격 | 5 | 0 201, -1·소수·숫자 문자열·null 400 | 201 / 400 |
| deposit | 5 | `false` 201, `"true"`·`"false"`·`0`·`null` 400 | 201 / 400 |
| request | 3 | 빈 문자열 201, 숫자·`null` 400 (누락은 201) | 201 / 400 |
| 검증 순서 | 1 | price와 deposit이 함께 틀리면 앞인 `price`만 알려 줌 | 400 |
| 요청 형식 | 7 | JSON 아님 `INVALID_JSON`(field 없음), body 없음·body `null`·객체가 아닌 JSON 값(문자열 `"InWon"`·숫자 `0`·boolean `true`) `VALIDATION_ERROR` + field `body`, JSON 배열 `guest.firstName` | 400 |

- 누락, 빈 값(`""`), `null`은 별개 케이스로 둡니다. 서비스 안에서 다른 조건으로 걸릴 수 있기 때문입니다. 필수 필드 8개와 선택 필드 `request`, body 전체에 각각 `null` 케이스를 둡니다.
- 선택 필드 `request`는 누락하면 201이지만 `null`은 400입니다. 명세의 "있으면 문자열"에서 `null`은 있는 값으로 보기 때문입니다.
- 이름 규칙은 **공백 없는 비어 있지 않은 문자열**입니다. 공백의 위치(앞, 뒤, 앞뒤, 중간)와 종류(스페이스, 탭)를 나눠 각각 거절되는지 확인합니다. 공백만 있는 이름(SVC-CASE-014)도 같은 규칙으로 거절됩니다.

명세에 없던 두 동작은 실행 결과를 보고 기대값을 정했습니다. reservation-service README의 "오류 응답"에도 같은 내용을 보완했습니다.

| 케이스 | 동작 | 결정 |
| --- | --- | --- |
| SVC-CASE-041 body 없음 | 400 `VALIDATION_ERROR` + `field: "body"` (`INVALID_JSON`이 아님) | 400으로 거절하면 정상. 명세를 구현에 맞춤 |
| SVC-CASE-019 앞뒤 공백 이름 | 서비스는 `" InWon "`을 받아 그대로 전달하고, Restful-booker가 공백을 제거해 `"InWon"`으로 저장 | 처음에는 정상으로 정했다가, **이름에 공백을 허용하지 않기로** 바꿔 400을 기대함. 서비스가 받아 주던 결함(S-1)은 수정됨 |

**이름 공백 정책의 변경 이력**

1. 처음에는 019를 서비스 결함으로 등록했다가(공백을 정규화하지 않고 전달), 공백 제거를 Restful-booker가 하는 정상 동작으로 보고 기대값을 공백을 제거한 값(`expectedBody`)으로 바꿨습니다. 중계 기록에 서비스가 보낸 body(`" InWon "`)가 남아 있어, 공백을 지운 곳이 서비스가 아니라 Restful-booker라는 것을 구분할 수 있었습니다.
2. 이후 **이름(`guest.firstName`, `guest.lastName`)에는 공백을 허용하지 않기로** 결정했습니다. 앞뒤 공백뿐 아니라 중간 공백, 탭도 400(`VALIDATION_ERROR`, 해당 field)이 기대값입니다. 그래서 019를 400으로 바꾸고, 공백 위치와 종류별 케이스 6개(052~057)를 추가했습니다.
3. 이 결정으로 **공백이 들어간 실제 이름도 거절됩니다.** `"In Won"`처럼 띄어 쓴 이름, `"Van Dyke"` 같은 성도 400입니다(054, 056). 이 영향을 알고 정한 정책이라는 것을 기록해 둡니다.
4. 정책을 바꿀 당시 서비스는 공백이 있는 이름을 받아 줘서 7행 모두 실패했고, 결함 S-1로 관리했습니다(KNOWN_FAIL). 서비스가 예약을 만들어 버렸기 때문에 정리 요청이 생성된 예약을 지웠습니다.
5. 서비스의 이름 검사를 공백 문자를 허용하지 않도록 고친 뒤, 7행이 FIXED?로 바뀌고 공백 없는 정상 이름(1글자 등 201 행 9개)은 그대로 201인 것을 확인했습니다. `knownIssue`를 지우고 S-1을 Fixed로 바꿔, 이제 7행은 일반 케이스로 회귀를 감시합니다.

### 실행

예약 API, 중계 서버, 케이스용 reservation-service를 먼저 띄운 뒤 실행합니다. 08용 서비스(3002)는 09에 필요 없습니다.

```bash
# 터미널 1: 예약 API
cd ~/Desktop/restful-booker && npm start

# 터미널 2: 중계 서버 (3101 → 3001)
npm run relay

# 터미널 3: 케이스용 reservation-service (3102 → 중계 서버)
cd ~/Desktop/reservation-service && PORT=3102 BOOKING_API_URL=http://localhost:3101 BOOKING_API_TIMEOUT_MS=1000 npm start

# 터미널 4: 테스트
npm run test:service-cases
```

## 예약 API 장애 테스트 (10)

예약 API가 실패하거나 응답하지 않을 때 reservation-service가 [서비스 README "오류 응답"](https://github.com/IWlastnameisKim/reservation-service) 표대로 응답하는지 확인합니다. 판정 기준은 09와 같이 **서비스의 상태 코드와 응답 body**입니다.

### 중계 서버로 장애 만들기

09의 중계 서버(`mocks/booking-relay.js`)에 장애를 걸고 푸는 관리 경로를 더했습니다. 예약 API(Restful-booker)는 그대로 두고, 서비스와 예약 API 사이에서 장애를 만듭니다.

| 경로 | 동작 |
| --- | --- |
| `PUT /_relay/fault` | 장애 걸기 (한 번에 하나, 다시 걸면 대체, 해제할 때까지 유지). 200 + 설정된 장애, 잘못된 값이면 400 `INVALID_FAULT` |
| `DELETE /_relay/fault` | 장애 해제. 걸려 있지 않아도 204 |

```json
{ "method": "POST", "path": "/booking", "type": "status", "status": 500 }
{ "method": "POST", "path": "/booking", "type": "disconnect" }
{ "method": "POST", "path": "/booking", "type": "delay", "ms": 1500 }
```

| 종류 | 중계 서버 동작 | 예약 API로 전달 | 서비스가 겪는 것 |
| --- | --- | --- | --- |
| `status` | 정상적인 HTTP 응답을 상태만 지정한 코드로 보냄 (`text/plain`) | 안 함 | 응답을 받음 → 502 |
| `disconnect` | 요청을 받은 즉시 HTTP 응답 없이 소켓을 닫음 | 안 함 | 연결 오류 → 503 |
| `delay` | 연결을 유지한 채 지정 시간 동안 아무것도 보내지 않은 뒤 전달 | 지연 후 함 | 제한 시간 초과 → 504 |

- method와 path(쿼리 제외)가 정확히 같은 호출에만 걸립니다. 예를 들어 `POST /auth`에 건 장애는 `POST /booking`에 영향이 없습니다.
- 장애가 걸린 호출도 기록에 남습니다. 기록에 `fault`(걸린 장애 종류, 없으면 `null`)가 추가됐고, `status`는 실제로 돌려준 값입니다(끊김은 `null`).

### 케이스 (4개, 요청 21개)

케이스가 4개라 데이터 파일 없이 요청을 나열합니다. 모든 케이스는 **장애 해제로 시작**해 이전 케이스의 장애가 남지 않게 하고, 장애 해제로 끝납니다.

| # | 서비스 요청 | 장애 | 기대 | 판정 보조 |
| --- | --- | --- | --- | --- |
| ① | `POST /reservations` | `POST /booking` 500 | 502 `{"error":"BOOKING_API_ERROR","upstreamStatus":500}` | |
| ② | `POST /reservations` | `POST /booking` 연결 끊김 | 503 `{"error":"BOOKING_API_UNAVAILABLE"}` | 응답 시간 < 1000ms |
| ③ | `POST /reservations` | `POST /booking` 1500ms 지연 | 504 `{"error":"BOOKING_API_TIMEOUT"}` | 응답 시간 ≥ 1000ms |
| ④ | `DELETE /reservations/{id}` | `POST /auth` 500 | 502 `{"error":"BOOKING_API_AUTH_FAILED","upstreamStatus":500}` | |

- **응답 body는 통째로 비교**합니다. 키가 빠지거나 더 있어도 실패입니다.
- **응답 시간으로 장애 종류 확인**: 503과 504는 상태 코드만으로는 중계 서버가 의도한 장애를 냈는지 알 수 없습니다. 끊김은 제한 시간(1초)을 기다리지 않고 바로 실패해야 하고, 지연은 제한 시간까지 기다려야 합니다.
- **④ `upstreamStatus`**: 서비스 README 표의 `BOOKING_API_AUTH_FAILED` 행에는 없지만 서비스가 돌려주는 값입니다. 중계 서버가 건 500이 그대로 전달됐다는 근거라 함께 비교합니다(작성자 결정).
- **④ 순서**: 시작 전 장애 해제 → 정상 예약 생성 → 장애 걸기(`POST /auth` 500) → 삭제 요청(502) → 장애 해제 → 예약 정리(204).
- 판정은 08처럼 `check-known-issues.js --report`(태그 방식)입니다. 실패는 모두 NEW_FAIL이고, 폴더 전체를 한 번 재실행합니다. 각 케이스가 장애 해제로 시작하므로 재실행해도 안전합니다.

### ③ 관찰: 504를 받아도 예약은 생김

중계 서버는 지연 뒤에 예약 API로 전달하므로, 서비스가 1초에 504로 포기한 뒤 **예약 API에는 예약이 만들어집니다.** 클라이언트는 실패 응답을 받았지만 예약은 있는 상태라, 클라이언트가 다시 시도하면 중복 예약이 생길 수 있습니다.

서비스 명세에 시간 초과 뒤의 처리가 정해져 있지 않아 결함이 아니라 **관찰 사항**으로 둡니다. ③ 끝의 세 요청은 판정하지 않고 기록과 정리만 합니다.

| 요청 | 하는 일 |
| --- | --- |
| ③ 지연된 호출 확인 | 1초를 기다린 뒤 중계 기록에서 지연된 호출의 결과를 로그로 남김 (실행 결과: `POST /booking` 1건, 예약 API 응답 200) |
| ③ 남은 예약 찾기 | 예약 API를 실행마다 고유한 lastName(`Fault${Date.now()}`)으로 검색해 로그로 남김 (실행 결과: 1건) |
| ③ 남은 예약 정리 | 찾은 예약을 서비스로 삭제 (204) |

### 확인한 것과 확인하지 않은 것

서비스 README "오류 응답" 표의 5xx 행 기준입니다. 400 행은 09, 404 행은 아직 확인하지 않았습니다.

| 상태 | `error` | 10에서 확인 | 확인하지 않음 |
| --- | --- | --- | --- |
| 502 | `BOOKING_API_ERROR` | `POST /booking`이 500 | 예약 API의 **503 응답**(서비스의 503으로 바뀌지 않고 502 `upstreamStatus: 503`이 되는지), **200 + HTML**(JSON이 아닌 응답), 조회(`GET /booking/{id}`)·삭제(`DELETE /booking/{id}`)의 실패 응답 |
| 502 | `BOOKING_API_AUTH_FAILED` | `POST /auth`가 500 | 200이지만 토큰이 없는 응답(Bad credentials) |
| 503 | `BOOKING_API_UNAVAILABLE` | `POST /booking` 연결 끊김 | 조회·삭제·인증 호출의 연결 끊김 |
| 504 | `BOOKING_API_TIMEOUT` | `POST /booking` 지연 | 조회·삭제·인증 호출의 지연 |

### 실행

09와 같은 구성입니다. 케이스용 서비스(3102)는 **제한 시간 1초**(`BOOKING_API_TIMEOUT_MS=1000`)로 띄웁니다. ③의 지연(1.5초)이 제한 시간을 넘게 하기 위해서이며, 09도 이 설정으로 그대로 통과합니다.

```bash
# 터미널 1: 예약 API
cd ~/Desktop/restful-booker && npm start

# 터미널 2: 중계 서버 (3101 → 3001)
npm run relay

# 터미널 3: 케이스용 reservation-service (3102 → 중계 서버, 제한 시간 1초)
cd ~/Desktop/reservation-service && PORT=3102 BOOKING_API_URL=http://localhost:3101 BOOKING_API_TIMEOUT_MS=1000 npm start

# 터미널 4: 테스트
npm run test:service-faults
```

## 테스트 케이스 문서

`docs/Restful-booker_API_테스트케이스.xlsx`에 데이터 기반 테스트를 **템플릿 + 데이터셋** 구조로 정리했습니다. 절차는 하나이고 입력만 여러 개라는 데이터 기반 테스트의 구조를 문서에도 그대로 옮긴 것입니다.

| 시트 | 내용 |
| --- | --- |
| 현황 | 템플릿별 PASS·FAIL·BLOCK·Not Tested·N/A 집계, 진행률·성공률, 심각도별 결함 현황 (모두 수식) |
| 템플릿 | 데이터 기반 테스트 1개 = 1행. 공통 사전조건, Method·Endpoint·Headers, 판정 기준, 데이터 파일, Postman 위치, 스크립트 검증 항목, 실행 명령 |
| 예약생성_데이터 / 부분수정_데이터 | 데이터 파일 1행 = 케이스 1행. 입력 body, 기대 Status·Response·저장값, 실제 결과, 결과, 결함 ID |
| 결함목록 | 결함 ID, API, 내용, 관련 케이스, 심각도, 상태 |

- **문서는 손으로 고치지 않고 생성합니다.** `npm run test:data && npm run test:data-patch && npm run docs:testcase`를 실행하면, 데이터 파일(케이스·결함 ID·비고)과 `data/defects.json`(결함 목록), JSON 리포트(실제 Status·저장값·결과)로 문서를 다시 만듭니다. 결과가 knownIssue와 맞지 않으면(NEW_FAIL이나 FIXED?가 남아 있으면) 생성을 멈춥니다. 문서는 1차 실행 리포트로 만들기 때문에, 1차에서 RETRY_OK가 나왔다면 테스트를 다시 실행한 뒤 생성합니다.
- **케이스 원본은 데이터 파일**입니다. 문서의 ID·케이스·목적·입력·기대 Status는 데이터 파일과 같아야 합니다.
- 케이스 추가 순서: 데이터 파일에 행 추가 → 실행 (새 행이 실패하면 NEW_FAIL) → 결함 판단 후 `knownIssue` 기입 → `npm run docs:testcase`로 문서 재생성
- 09(서비스 케이스)는 아직 문서에 넣지 않았습니다.

## 응답 스키마 검증

상태 코드와 특정 값 비교만으로는 **서버가 명세와 다른 모양의 데이터를 돌려주는 것**을 잡지 못합니다. 그래서 응답 구조(필드 구성, 타입, 날짜 형식)를 JSON Schema로 검증합니다.

### 구조

| 위치 | 하는 일 |
| --- | --- |
| 컬렉션 Pre-request | 응답 스키마 3개를 정의해 변수로 등록. 모든 요청 전에 실행되며, 명세가 바뀌면 이 한 곳만 고침 |
| 각 요청 After response | 응답이 200일 때 `pm.response.to.have.jsonSchema(...)`로 해당 스키마 검증 |

| 스키마 | 대상 응답 | 적용 요청 |
| --- | --- | --- |
| `schema.auth` | `POST /auth` 성공 `{ token }` | 01 Auth, 07 Auth |
| `schema.bookingCreated` | `POST /booking` `{ bookingid, booking }` | 01 예약 생성, 06, 07 예약 생성 |
| `schema.booking` | `GET`·`PATCH /booking/{id}` 예약 객체 | 02 예약 조회·변경·재조회, 07 PATCH·재조회 |

- 예약 객체: firstname·lastname은 1글자 이상의 string(`minLength: 1`, 빈 이름 불허 결정), totalprice는 number, depositpaid는 boolean, checkin·checkout은 `YYYY-MM-DD` 문자열, additionalneeds는 optional string. 명세에 없는 필드가 오면 실패(`additionalProperties: false`)
- 200일 때만 검증: 실패 응답(400, 404 등)은 모양이 다르고, 그 경우는 상태 코드 판정이 맡음
- 03-Regression에는 아직 적용하지 않음 (데이터 케이스와의 중복 정리 때 함께 적용 예정)

### 스키마 검증이 잡는 것과 못 잡는 것

| 구분 | 케이스 |
| --- | --- |
| 스키마 위반으로 잡힘 (PATCH 12행, POST 2행) | `0NaN-aN-aN` 날짜 (PATCH-17, 22~25, 27, 28), `null` (PATCH-30), 다른 타입 (PATCH-10, 11, 18), 빈 이름 (PATCH-31, POST-15, `minLength`), POST-07 |
| 스키마는 통과, 값 비교로만 잡힘 | 숫자로 변환된 가격, 음수, 0박, 평년 2월 29일 → 3월 1일 |

스키마는 **모양**을 보고 **의미**(음수인지, 날짜 순서, 보낸 값이 그대로 저장됐는지)는 보지 않으므로 값 비교를 대체하지 않고 함께 씁니다. 명세에 없는 제약은 넣지 않는 것이 원칙이지만, 이름의 최소 길이(`minLength: 1`)는 빈 이름 불허 결정(P-12)에 따라 추가했습니다.

## 알려진 결함 관리 (known issue)

데이터 기반 테스트는 기대값을 명세 기준으로 작성하기 때문에, 결함이 고쳐지기 전까지 늘 실패합니다. 그대로 두면 CI가 항상 빨간색이라 **새로 생긴 실패를 알아챌 수 없습니다.** 그래서 실패를 알려진 결함과 새 실패로 나눠 판정합니다.

1. 데이터 파일의 실패 행에 `knownIssue`로 결함 ID를 적습니다. (POST 10행, PATCH 24행) regression은 `data/regression-known-issues.json`에 결함 태그(`[Bug-1]` 등) 5개를 등록하고, 테스트 이름의 태그로 판정합니다.
2. Newman은 `--suppress-exit-code`로 끝까지 실행하고, 결과를 JSON(`reports/*.json`)으로 저장합니다.
3. `scripts/check-known-issues.js`가 JSON 리포트와 데이터 파일을 행 단위로 비교해 분류합니다.
4. NEW_FAIL·SETUP_FAIL이 있으면 **그 부분만 한 번 더 실행**해서, 일시적인 환경 문제인지 확인합니다(아래 "실패 재실행").
5. 최종 분류로 종료 코드를 정합니다.

| 분류 | 조건 | 판정 | 할 일 |
| --- | --- | --- | --- |
| PASS | 표시 없음, 통과 | 통과 | |
| KNOWN_FAIL | `knownIssue` 있음, 실패 | 통과 (기록만) | |
| FIXED? | `knownIssue` 있음, **통과** | 통과 + 경고 | 결함이 수정됐는지 확인하고 `knownIssue` 제거, 결함목록 상태를 Fixed로 변경 |
| RETRY_OK | 1차에 NEW_FAIL·SETUP_FAIL, **재실행에서 예상대로 동작** | 통과 + 경고 | 일시적인 환경 문제로 판단. 같은 케이스에서 반복되면 원인 확인 |
| NEW_FAIL | 표시 없음, **실패** | **실패** | 새 결함인지, 테스트 문제인지 확인 |
| SETUP_FAIL | 판정 대상이 아닌 요청(토큰 발급, 예약 생성, 정리)에서 실패 | **실패** | 환경·준비 단계 확인 |
| NOT_RUN | 행이 실행되지 않음, 또는 반복 횟수가 행 수와 다름 | **실패** | 폴더·데이터 파일 지정 확인 |

- 07은 `--targets "PATCH,수정 후 재조회"`로 판정 대상을 지정합니다. 예약 생성이 실패해 재조회가 깨진 경우를 결함으로 착각하지 않도록, 준비 단계 실패는 알려진 결함 행이어도 SETUP_FAIL로 처리합니다.
- 결함이 수정되어 통과하면 테스트는 그대로 둡니다. `knownIssue`만 지우면 그 행은 일반 케이스가 되어, 이후 다시 실패하면 NEW_FAIL로 잡힙니다. 즉 수정된 결함의 회귀 감시는 데이터 행이 맡습니다.
- CI에서는 분류 결과가 실행 화면의 Summary 표와 경고·오류 표시(annotation)로 나옵니다.
- smoke는 알려진 결함 목록 없이(`--known` 생략) 같은 스크립트로 판정합니다. 모든 실패가 NEW_FAIL이고, 재실행 대상이 됩니다.

### 실패 재실행

공용 서버(Restful-booker)는 **10분마다 데이터를 초기화**합니다. 실행 도중 초기화가 끼면, 그 순간 실행 중이던 케이스의 토큰과 예약이 사라져 결함과 무관한 실패가 납니다. 실제로 CI에서 이 때문에 data-patch job이 한 번 실패했고, Re-run에서 통과했습니다.

| 흔적 | 의미 |
| --- | --- |
| PATCH 응답이 6~7초 걸림 | 서버가 초기화하는 동안 대기 |
| PATCH·삭제 403, 재조회 404 | 토큰과 예약이 함께 사라짐 |
| 다음 행의 bookingid가 20번대로 돌아감 | 데이터가 초기 상태로 돌아감 |

그래서 판정 스크립트가 실패한 부분을 바로 다시 실행하고, 그 결과로 환경 문제인지 로직 문제인지 구분합니다.

```
1차 실행 (끝까지 실행) → 분류 → NEW_FAIL·SETUP_FAIL이 있으면 → 그 부분만 재실행 → 최종 분류
```

| 1차 | 재실행 | 판단 | 최종 |
| --- | --- | --- | --- |
| NEW_FAIL / SETUP_FAIL | 예상대로 (PASS, KNOWN_FAIL, FIXED?) | 일시적인 환경 문제 | **RETRY_OK** (통과 + 경고) |
| NEW_FAIL / SETUP_FAIL | 또 실패 | 로직 문제 가능성 | 1차 상태 유지 (**실패**) |

- **재실행 범위**: 데이터 기반(06, 07)은 실패한 행만 다시 실행합니다. 행마다 토큰과 예약을 새로 만들기 때문입니다. smoke·regression은 요청끼리 값(`token`, `bookingid`)을 주고받으므로 처음 실행한 폴더 전체를 다시 실행합니다.
- **같은 조건으로 재실행**: 첫 실행 리포트에 들어 있는 컬렉션, 환경(`--env-var`로 바꾼 `baseUrl` 포함), 실행한 폴더를 그대로 사용합니다. 그래서 `package.json`에 폴더를 두 번 적을 필요가 없습니다.
- **재실행하지 않는 경우**: NOT_RUN과 반복 횟수 불일치는 실행 구성의 문제라 다시 돌려도 같으므로 재실행하지 않습니다. `--no-retry`를 붙이면 재실행 없이 1차 결과로만 판정합니다.
- **결과 확인**: 터미널과 Summary에 `1차 SETUP_FAIL → 재실행 PASS`처럼 두 결과가 함께 나오고, 재실행 리포트는 `reports/<이름>-retry.html`, `-retry.json`에 저장됩니다.
- **주의**: RETRY_OK는 통과로 처리되므로, 가끔만 재현되는 결함도 경고로만 남을 수 있습니다. 경고가 같은 케이스에서 반복되면 결함 가능성을 확인합니다.

## 설치

처음 받은 PC에서 실행하기까지 필요한 것과 설치 순서입니다. 명령은 macOS 터미널(또는 VS Code 터미널) 기준입니다.

| 순서 | 도구 | 용도 | 설치 방법 |
| --- | --- | --- | --- |
| 1 | Git | 레포 받기, 변경 관리 | Xcode Command Line Tools |
| 2 | Node.js (npm 포함) | Newman과 스크립트 실행 | 공식 설치 파일 또는 Homebrew |
| 3 | 레포 | 컬렉션, 데이터, 스크립트 | `git clone` |
| 4 | newman, newman-reporter-htmlextra, exceljs | 컬렉션 실행, HTML 리포트, 테스트 케이스 문서 생성 | `npm ci` (레포 안에 설치) |
| (선택) | Postman 앱 | 컬렉션 편집 | 공식 설치 파일 |

### 1. Git

```bash
xcode-select --install     # 설치 창이 뜨면 [설치] 선택
git --version              # 버전이 나오면 완료
```

처음 커밋하기 전에 작성자 정보를 한 번 등록합니다. 이메일은 GitHub 계정에 등록된 주소를 사용합니다.

```bash
git config --global user.name "이름"
git config --global user.email "GitHub 계정 이메일"
git config --global core.precomposeunicode true   # macOS 한글 파일명이 깨져 보이지 않게
```

### 2. Node.js (npm 포함)

npm은 Node.js를 설치하면 함께 설치됩니다. CI와 같은 **LTS 버전**을 사용합니다.

방법 A. 공식 설치 파일: [nodejs.org](https://nodejs.org/)에서 LTS `.pkg`를 받아 설치

방법 B. Homebrew

```bash
# Homebrew가 없으면 먼저 설치
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

brew install node
```

설치 확인 (터미널을 새로 연 뒤):

```bash
node -v    # v22.x 처럼 버전이 나오면 완료
npm -v
```

### 3. 레포 받기

```bash
cd ~/Desktop
git clone https://github.com/IWlastnameisKim/api-test-restful-booker.git
cd api-test-restful-booker
```

ZIP으로 받으면 Git 이력이 없어서 commit·push를 할 수 없습니다. `git clone`으로 받습니다.

### 4. 의존성 설치 (newman, htmlextra, exceljs)

```bash
npm ci
```

`package-lock.json`에 적힌 버전 그대로 `node_modules/` 폴더에 설치합니다. 이 레포에 필요한 패키지는 `package.json`의 `devDependencies`에 모두 들어 있어서, 하나씩 설치할 필요가 없습니다.

| 패키지 | 용도 |
| --- | --- |
| `newman` | Postman 컬렉션을 터미널에서 실행 |
| `newman-reporter-htmlextra` | `-r htmlextra` HTML 리포트 생성 |
| `exceljs` | `npm run docs:testcase`로 테스트 케이스 문서(xlsx) 생성 |

`npm ci`와 `npm install`의 차이:

| 명령 | 동작 | 사용 시점 |
| --- | --- | --- |
| `npm ci` | `node_modules`를 지우고 lock 파일 버전 그대로 설치. lock 파일을 바꾸지 않음 | 레포를 받은 직후, CI |
| `npm install` | 범위(`^6.2.3`) 안에서 설치하고 lock 파일을 갱신할 수 있음 | 패키지를 추가하거나 버전을 올릴 때 |
| `npm install -D 패키지명` | 새 패키지를 `devDependencies`에 추가 | 새 도구가 필요할 때 |

설치 확인:

```bash
npx newman --version    # 6.x 가 나오면 완료
```

Newman은 전역(`-g`)으로 설치하지 않습니다. `npm run`과 `npx`가 레포 안의 `node_modules/.bin/newman`을 사용하므로, PC마다 버전이 달라지지 않습니다. 전역 설치한 newman을 쓰려면 htmlextra도 전역으로 설치해야 합니다(`npm install -g newman newman-reporter-htmlextra`). 전역 newman은 레포 안의 리포터를 찾지 못하기 때문입니다.

### 5. 동작 확인

```bash
npm run test:smoke
open reports/smoke.html    # 브라우저에서 리포트 열기
```

터미널에 요청별 결과가 나오고 `reports/smoke.html`이 생기면 설치가 끝난 것입니다. `reports/`는 실행할 때마다 다시 만들어지므로 Git에 올리지 않습니다(`.gitignore`).

### (선택) Postman 앱

컬렉션을 수정할 때만 필요합니다. 실행은 Newman만으로 됩니다.

1. [postman.com/downloads](https://www.postman.com/downloads/)에서 설치 후 로그인 (같은 계정이면 워크스페이스가 동기화됨)
2. 동기화되지 않으면 Import로 `collections/`, `env/` 파일을 불러옴
3. 수정한 뒤에는 컬렉션 `...` → Export(v2.1) → `collections/Restful-booker.postman_collection.json`에 덮어쓰고, VS Code에서 diff를 확인한 뒤 커밋

### 설치 중 자주 나는 문제

| 증상 | 원인 | 해결 |
| --- | --- | --- |
| `command not found: node` | 설치 직후 터미널이 이전 PATH를 사용 | 터미널(VS Code)을 완전히 닫고 다시 열기 |
| `command not found: newman` | 전역 설치가 없음 (정상) | `npx newman ...` 또는 `npm run ...`으로 실행 |
| `npm ci` 실행 시 lock 파일 관련 오류 | `package.json`과 `package-lock.json`이 맞지 않음 | `npm install`로 lock 파일을 갱신하고 함께 커밋 |
| `Cannot find module 'exceljs'` 등 | 의존성 미설치 | `npm ci` |
| `newman: could not find "htmlextra" reporter` | 전역 newman으로 실행 | `npm run ...`으로 실행하거나 htmlextra도 전역 설치 |
| HTML 리포트 화면이 깨짐 | htmlextra 리포트가 CDN에서 스타일을 불러옴 (오프라인) | 인터넷 연결 후 열기. 내용은 `reports/*.json`에도 있음 |

## 실행 방법

설치는 위 [설치](#설치)를 참고합니다.

```bash
# 의존성 설치 (package-lock.json의 버전 그대로)
npm ci

# 정상 흐름만
npm run test:smoke

# 알려진 결함 회귀 테스트
npm run test:regression

# 데이터 기반 입력값 검증 (예약 생성)
npm run test:data

# 데이터 기반 입력값 검증 (부분 수정)
npm run test:data-patch

# smoke + regression (smoke 성공 시 regression 이어서 실행)
npm run test:api

# 서버 간 통신 (예약 API와 reservation-service를 먼저 실행)
npm run test:service

# 서비스 입력 검증 (예약 API, 중계 서버, 케이스용 reservation-service를 먼저 실행)
npm run test:service-cases

# 예약 API 장애 시 서비스 오류 응답 (09와 같은 구성, 케이스용 서비스는 제한 시간 1초)
npm run test:service-faults
```

각 스크립트는 `newman run`에 `--folder`로 실행 그룹을 지정하고, 터미널 출력과 HTML 리포트를 함께 생성합니다.

| 스크립트 | 리포트 |
| --- | --- |
| `test:smoke` | `reports/smoke.html`, `reports/smoke.json` |
| `test:regression` | `reports/regression.html`, `reports/regression.json` |
| `test:data` | `reports/data.html`, `reports/data.json` |
| `test:data-patch` | `reports/data-patch.html`, `reports/data-patch.json` |
| `test:service` | `reports/service.html`, `reports/service.json` |
| `test:service-cases` | `reports/service-cases.html`, `reports/service-cases.json` |
| `test:service-faults` | `reports/service-faults.html`, `reports/service-faults.json` |

모든 스크립트는 Newman 실행 뒤 `check-known-issues.js`로 판정하며, 실패를 재실행하면 `reports/<이름>-retry.html`, `-retry.json`이 추가로 생깁니다.

`test:data`와 `test:data-patch`는 `-d` 옵션으로 데이터 파일의 행 수만큼 반복 실행한 뒤, 이어서 `check-known-issues.js`로 판정합니다. Postman 앱의 Runner에서는 데이터 파일 실행이 유료 기능이라, Newman으로 실행합니다.

리포트의 Failed Tests 탭에서 실패 상세(기대값 vs 실제값)를, Total Requests 탭의 Console Log에서 스크립트가 남긴 기록(보낸 값과 저장된 값 등)을 확인할 수 있습니다.

## CI (GitHub Actions)

### 공용 서버 테스트 (01~07): `api-test.yml`

`main`에 push하거나 Actions 탭에서 수동 실행(`workflow_dispatch`)하면 `.github/workflows/api-test.yml`이 네 job을 병렬로 실행합니다.

| job | 실행 | 설정 |
| --- | --- | --- |
| smoke | `npm run test:smoke` | 재실행 후에도 실패가 남으면 워크플로 실패 |
| regression | `npm run test:regression` | 새 실패가 있으면 워크플로 실패. 알려진 결함 태그(`data/regression-known-issues.json`)의 실패는 Summary에 기록 |
| data | `npm run test:data` | 새 실패·준비 실패가 있으면 워크플로 실패. 알려진 결함은 Summary에 기록 |
| data-patch | `npm run test:data-patch` | 위와 같음 |

- 모든 job이 `if: always()`로 테스트가 실패해도 리포트를 Artifacts(`smoke-report`, `regression-report`, `data-report`, `data-patch-report`)로 업로드합니다. 재실행이 있었다면 `-retry` 리포트도 함께 올라갑니다.
- 재실행으로 통과한 실패(RETRY_OK)는 job을 실패시키지 않고, 실행 화면에 노란 경고로 표시됩니다.
- `npm ci`와 `package-lock.json`으로 로컬과 CI가 같은 버전으로 실행되며, `setup-node`의 `cache: npm`으로 설치 시간을 줄입니다.
- 버전은 고정하고, 업데이트는 Dependabot PR로 받아 CI 통과를 확인한 뒤 반영합니다.

### 서비스 테스트 (08·09·10): `service-tests.yml`

08·09·10은 로컬 서버 4개가 필요해서 별도 workflow(`.github/workflows/service-tests.yml`)가 한 job에서 서버를 띄우고 순서대로 실행합니다. `api-test.yml`과 따로 동작합니다.

**두 레포 어느 쪽에 push해도 실행됩니다.**

```
테스트 레포 (api-test-restful-booker)                  서비스 레포 (reservation-service)
  push(main) · 수동 실행                                  push(main) · 수동 실행
        │                                                    │
        ▼                                                    ▼
  service-tests.yml  ◀──── workflow_call ────  service-tests.yml
  (서비스는 main, 수동 실행은 입력값)            uses: IWlastnameisKim/api-test-restful-booker/
                                                       .github/workflows/service-tests.yml@main
                                                 with: service_ref = push한 커밋 또는 버튼에서 고른
                                                       브랜치의 최신 커밋(github.sha)
                                                 secrets: inherit
```

- **재사용 workflow**: 테스트 레포의 `service-tests.yml`이 `push`(main), `workflow_dispatch`, `workflow_call` 세 가지로 실행됩니다. 입력 `service_ref`(기본 `main`)로 테스트할 서비스 커밋을 받습니다. 수동 실행과 `workflow_call`에서 쓰이고, push에는 입력이 없어 `main`입니다.
- **버튼으로 실행 (`workflow_dispatch`)**: 두 레포 모두 Actions 탭 → 왼쪽에서 Service Tests 선택 → **Run workflow**로 실행합니다.
  - 테스트 레포: 입력칸 `service_ref`에 reservation-service의 브랜치·태그·커밋을 넣으면 그 코드로 테스트합니다(기본값 `main`).
  - 서비스 레포: 입력칸이 없고, 버튼에서 고른 브랜치의 최신 커밋으로 테스트합니다.
  - `api-test.yml`(01~07)도 테스트 레포 Actions 탭에서 같은 방법으로 실행할 수 있습니다.
- **테스트 레포 커밋**: 테스트 레포에서 실행되면 그 커밋을, 서비스 레포에서 불리면 `main`을 받습니다. `actions/checkout`의 기본값은 부른 쪽 레포라서 `repository`를 명시했습니다.
- **Restful-booker는 최신**: `mwinteringham/restful-booker`의 기본 브랜치를 받습니다. 원본이 바뀌면 결과가 달라질 수 있습니다.

| 순서 | 단계 | 내용 |
| --- | --- | --- |
| 1 | 코드 받기 | 테스트 레포(작업 폴더), reservation-service(`service_ref`)와 Restful-booker를 `_servers/` 아래에 받음 |
| 2 | 서버 실행 | Restful-booker 3001, 서비스 3002(→3001, 제한 시간 5000ms), 중계 서버 3101(→3001), 서비스 3102(→3101, 제한 시간 1000ms). 출력은 `logs/*.log`. CI에는 `.env`가 없어 서비스는 환경변수를 직접 넣고 `node server.js`로 실행 |
| 3 | 응답 대기 | 네 서버가 응답할 때까지 1초 간격으로 확인. 30초 안에 안 뜨면 서버 로그를 출력하고 실패 |
| 4 | 테스트 | `test:service` → `test:service-cases` → `test:service-faults`. 앞이 실패해도 뒤는 실행(서버가 떴을 때만), 하나라도 실패하면 job 실패 |
| 5 | 업로드 | `reports/service*.html`·`.json`과 서버 로그 4개를 Artifact `service-tests-report`로 업로드 (실패해도 업로드) |

**Secret 등록 (두 레포 모두)**

서비스가 예약을 삭제할 때 쓰는 비밀번호(`BOOKING_API_PASSWORD`, Restful-booker 연습 계정 `admin`의 비밀번호)를 Secret으로 받습니다. 테스트 레포에 push하면 테스트 레포의 Secret을, 서비스 레포에 push하면 `secrets: inherit`로 서비스 레포의 Secret을 쓰므로 **두 레포 모두에 등록**합니다.

1. 레포의 **Settings → Secrets and variables → Actions**
2. **New repository secret**
3. Name `BOOKING_API_PASSWORD`, Secret에 비밀번호 입력 → **Add secret**

Secret이 없으면 서비스가 설정 오류로 시작하지 않아 "서버 응답 대기"에서 실패하고, 로그에 `BOOKING_API_PASSWORD: 값이 없음`이 출력됩니다.

## 실행 결과

| 그룹 | requests | assertions | 실패 | 결과 |
| --- | --- | --- | --- | --- |
| smoke | 7 | 15 | 0 | 모두 통과 |
| regression | 9 | 12 | 5 | 알려진 결함 5건 (KNOWN_FAIL 5, NEW_FAIL 0) |
| data | 16 (iterations 16) | 31 | 12 | PASS 6, KNOWN_FAIL 10, NEW_FAIL 0 (POST-007, 015는 스키마 위반 포함) |
| data-patch | 185 (iterations 37) | 370 | 66 | PASS 13, KNOWN_FAIL 24, NEW_FAIL 0 (스키마 위반 12행 × PATCH·재조회 2곳 포함) |
| service | 4 | 16 | 0 | 모두 통과 (로컬 구성: 예약 API + reservation-service). ① 3, ② 8, ③ 3, ④ 2 |
| service-cases | 196 (iterations 60) | 380 | 0 | PASS 60, NEW_FAIL 0. 400 행 51개 모두 예약 API 호출 0건, 201 행 9개 모두 호출 1건 + 교차 검증 |
| service-faults | 21 | 32 | 0 | 모두 통과. ① 502 `BOOKING_API_ERROR`, ② 503 (5ms), ③ 504 (1006ms, 예약 API에 예약 1건 생김 → 정리), ④ 502 `BOOKING_API_AUTH_FAILED` |

regression의 실패 5건은 모두 **알려진 결함에 대한 회귀 테스트**입니다(Bug-1, 4, 8, 9, 11). 통과하는 7건은 Setup의 토큰 발급·예약 생성과 각 스키마 검증, `[Bug-1] 로그인 실패 시 토큰 없음`, CleanUp의 삭제와 삭제 후 조회입니다.
결함이 수정되면 해당 테스트가 PASS로 바뀌고, 다시 FAIL이 되면 결함이 재발한 것으로 판단합니다.

data-patch는 요청·스크립트 오류 없이 37행이 모두 실행됩니다. 기대 200인 14행 중 13행이 통과하고(`checkin`만 수정 1행 실패), 거절돼야 할 23행은 **모두 200을 반환**했습니다.

## 발견한 결함

| 번호 | 요청 | 입력 | 기대 | 실제 | 심각도 |
| --- | --- | --- | --- | --- | --- |
| Bug-1 | `POST /auth` | 틀린 비밀번호 | 401 | 200 + `Bad credentials` | 중 |
| Bug-2 | `POST /booking` | 음수 가격 (경계 -1부터) | 400 | 200, 음수로 저장 | 상 |
| Bug-4 | `PATCH /booking/{id}` | 인증 토큰 없음 | 401 | 403 | 중 |
| Bug-5 | `POST /booking` | 필수값(firstname) 누락 | 400 | 500 | 중 |
| Bug-6 | `POST /booking` | 체크아웃이 체크인과 같거나 이전 (경계 0박부터) | 400 | 200, 그대로 저장 | 상 |
| Bug-7 | `POST /booking` | 체크인에 날짜가 아닌 값 | 400 | 200, `0NaN-aN-aN`으로 저장 | 상 |
| Bug-8 | `GET /booking?checkin=zz` | 잘못된 날짜 조건 | 400 | 500 | 중 |
| Bug-9 | `GET /booking?checkin=zz` | 에러 응답 형식 | JSON | `text/plain` | 하 |
| Bug-10 | `POST /booking` | 가격 `"11ㅁㅁㅁ1"` | 400 | 200, `11`로 잘려 저장 | 상 |
| Bug-11 | `DELETE /booking/{id}` | 이미 삭제된 예약 | 404 | 405 | 하 |
| D-1 | `POST /booking` | depositpaid 문자열 (`"true"`, `""`) | 400 | 200, truthy 규칙으로 변환 저장 (`"true"`→true, `""`→false) | 중 |
| D-2 | `POST /booking` | depositpaid `"false"` (문자열) | 400 | 200, **`true`로 저장 (의미가 반대로 뒤집힘)** | 상 |
| D-3 | `POST /booking` | 평년 2월 29일 `2026-02-29` | 400 | 200, `2026-03-01`로 넘어가 저장 | 중 |
| D-4 | `POST /booking` | firstname `""` (빈 이름) | 400 | 200, 빈 문자열 저장 (PATCH의 P-12와 같은 결함) | 중 |

- Bug-3(PATCH 음수 가격)은 P-6과 같은 결함이라 P-6으로 통합했습니다. 03-Regression에서 데이터 케이스와 겹치던 Bug-2·3·5·6·7·10 요청은 제거하고, 데이터 케이스(POST-003, PATCH-019, POST-005, POST-006, POST-007, POST-004)가 검증합니다.

**depositpaid `"false"` → `true`**: 문자열을 boolean으로 변환할 때 비어 있지 않으면 `true`가 되는 것으로 보입니다. `"true"`만 테스트했다면 결과가 우연히 맞아 낮은 우선순위로 판단했을 결함으로, 값이 두 개뿐인 필드는 양쪽 값을 모두 테스트해야 함을 보여줍니다. 보증금 미납 예약이 납부로 기록될 수 있습니다.

### PATCH 데이터 기반 테스트에서 발견한 결함

`PATCH /booking/{id}`에는 입력 검증이 없습니다. 타입·범위·형식이 잘못된 값도 200으로 응답하고 그대로 저장합니다.

| 번호 | 입력 | 기대 | 실제 | 심각도 |
| --- | --- | --- | --- | --- |
| P-1 | `bookingdates`에 `checkin`만 보냄 | 200, `checkout` 유지 | 200, 보내지 않은 `checkout`이 `0NaN-aN-aN`으로 바뀜 | 상 |
| P-2 | `bookingdates`에 `checkout`만 보냄 | 400 (기존 checkin보다 이전 날짜) | 200, 보내지 않은 `checkin`이 `0NaN-aN-aN`으로 바뀜 | 상 |
| P-3 | firstname `123`, lastname `true`, additionalneeds `100` | 400 | 200, 숫자·boolean 그대로 저장 | 상 |
| P-4 | totalprice `"990"` (문자열) | 400 | 200, 숫자 `990`으로 변환 저장 | 중 |
| P-5 | totalprice `"9ㅁ90"` | 400 | 200, `9`로 잘려 저장 (Bug-10과 같은 유형) | 상 |
| P-6 | totalprice `-1` (음수 경계) | 400 | 200, 음수 저장 | 상 |
| P-7 | depositpaid `0` | 400 | 200, `false`로 변환 저장 | 중 |
| P-8 | 체크아웃이 체크인과 같음 (0박, 기간 경계) | 400 | 200, 그대로 저장 | 상 |
| P-9 | 날짜 `"20180101"`, `"26th Oct 2026"`, `2026-13-01`, `""`, bookingdates에 문자열 | 400 | 200, `0NaN-aN-aN`으로 저장 | 상 |
| P-10 | 평년 2월 29일 `2026-02-29` | 400 | 200, 다음 날로 넘어가 저장 | 중 |
| P-11 | firstname `null` | 400 | 200, `null` 저장 | 상 |
| P-12 | firstname `""` | 400 | 200, 빈 문자열 저장 | 중 |
| P-13 | depositpaid 문자열 (`"true"`, `"false"`, `""`) | 400 | 200, truthy 규칙으로 변환 저장. **`"false"`도 true로 저장 (의미 반전)** | 상 |
| P-14 | 빈 body, 필드명 대문자, 정의되지 않은 필드 | 400 | 200, 값 변화 없음 | 하 |

- **P-1, P-2**: 명세대로 일부 필드만 보낸 요청에서 데이터가 망가지는 결함입니다. `bookingdates` 객체를 기존 값과 합치지 않고 통째로 덮어쓰는 것으로 보입니다. 정상 수정 케이스를 대조군으로 넣어 발견했습니다.
- **P-13**: 처음에는 원본이 `true`라 "문자열을 무시한다"와 "truthy로 변환한다"가 구분되지 않았습니다. 07 예약 생성 원본을 `false`로 바꾸자 `"false"`가 true로 저장되는 것이 드러나, 정책 질문이 아니라 결함(POST의 D-2와 같은 유형)으로 확정했습니다. 값이 두 개뿐인 필드는 원본도 양쪽 값으로 테스트해야 합니다. 숫자 `0`은 false로 변환됩니다(P-7).
- **P-14**: 수정할 필드가 하나도 없는 요청도 성공으로 응답합니다.

### reservation-service에서 발견한 결함 (09)

| 번호 | 입력 | 기대 | 실제 (수정 전) | 심각도 | 상태 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 이름에 공백 (앞뒤·앞·뒤·중간·탭, firstName·lastName) | 400 `VALIDATION_ERROR`, 해당 field | 201, 예약 API를 호출해 예약 생성. 앞뒤 공백은 Restful-booker가 제거해 저장(`" Kim "`→`"Kim"`), 중간 공백과 탭은 그대로 저장(`"In Won"`, `"In\tWon"`) | 중 | Fixed |

- 명세(이름에 공백 불허)와 달리 서비스가 공백이 있는 이름을 검증하지 않습니다. 공백만 있는 이름은 빈 이름으로 거절되므로, "비어 있지 않은지"만 확인하고 공백 포함 여부는 확인하지 않는 것으로 보입니다.
- **수정**: reservation-service의 이름 검사를 "비어 있지 않고 공백 문자(`\s`: 스페이스, 탭, 줄바꿈, 유니코드 공백 등)가 하나도 없음"으로 고쳤습니다. 오류 메시지는 "공백 없는, 비어 있지 않은 문자열이어야 합니다". 09에서 7행 모두 400 + 해당 field, 예약 API 호출 0건으로 바뀐 것을 확인하고 Fixed로 처리했습니다. 결함 행은 이력으로 남겨 둡니다.

**추가 관찰**

- 삭제 성공 응답이 `201 Created`로 반환됨 (삭제에 대해 "생성됨"을 의미하는 코드)
- 날짜 입력 시 `2026/11/01` 형식도 `2026-11-01`로 변환되어 저장됨 (명세 외 형식 허용, 정책 확인 필요)
- 목록 검색 시 이름의 대소문자를 구분함 (정책 확인 필요)

## 테스트 설계 원칙

- **기대값은 명세 기준**: 현재 서버 동작이 아니라 올바른 동작을 기대값으로 작성해, 결함을 정상으로 고정하지 않도록 함
- **수정 후에도 유효한 테스트**: "결함이 고쳐지면 이 테스트는 PASS가 되는가?"를 기준으로 작성. 판정은 상태 코드로 하고, 응답 바디는 성공(200)일 때만 파싱
- **판정과 기록의 분리**: 판정은 `pm.test` 안의 검증문으로, 실제 저장된 값 등 증거는 `pm.test` 밖의 `console.log`로 기록
- **한 요청에 한 가지 원인**: 테스트할 조건 하나만 바꾸고 나머지는 정상값으로 유지
- **방어적 스크립트**: 토큰·bookingid는 응답이 성공이고 값의 타입이 맞을 때만 저장. 실패 응답이 기존 값을 덮어쓰지 않도록 함
- **응답 구조 검증**: 값 비교와 별개로, 응답이 명세의 모양(필드, 타입, 형식)을 지키는지 JSON Schema로 확인. 스키마는 컬렉션 한 곳에서 정의
- **부작용 검증**: 상태 코드만이 아니라 재조회로 실제 저장 여부를 확인 (수정 후 재조회, 삭제 후 조회)
- **경계값 중심 설계**: 분할마다 경계에 맞닿은 값만 남겨 케이스 수를 줄이면서 결함 검출력을 유지. 단일 필드(가격, 날짜)와 필드 간 관계(숙박 기간)를 구분
- **케이스 설계와 실행의 분리**: 동등 분할·경계값으로 뽑은 입력값 케이스는 데이터 파일로 관리하고, 검증 로직은 요청 하나에 공통으로 둠
- **행 간 독립**: 데이터 기반 테스트에서 행마다 필요한 데이터를 새로 만들어, 실행 순서나 앞 행의 결과에 영향을 받지 않도록 함
- **거절 케이스도 저장 결과 확인**: 400이 기대인 요청도 재조회해 원본이 유지됐는지 확인. 상태 코드가 맞아도 값이 바뀌었다면 결함

## 향후 계획

- [x] GitHub Actions로 push 시 자동 실행 및 리포트 보관
- [x] smoke / regression 분리 실행
- [x] Dependabot으로 의존성 업데이트 자동화
- [x] 실패 메시지에 테스트 의도 추가 (`pm.expect(값, "설명")`, 데이터 기반 테스트)
- [x] 테스트 케이스 문서화 (템플릿 + 데이터셋), 데이터 파일에 `id`·`purpose` 추가
- [x] 테스트 이름에 케이스 ID 표시 (`[BKG-PATCH-013] ...`)로 리포트와 문서 연결
- [x] 알려진 결함(`knownIssue`)과 새 실패를 구분해 data·data-patch job의 `continue-on-error` 제거
- [x] 응답 스키마 검증 표준화 (컬렉션 레벨 스키마 정의, 01·02·06·07 적용)
- [x] regression(03)에 known issue 방식 적용, 03과 데이터 케이스 중복 정리. regression job `continue-on-error` 제거
- [x] 동등 분할 대표값을 경계값 케이스로 교체 (가격, 숙박 기간, 날짜 유효성, 이름 길이)
- [x] P-12 빈 이름 정책 결정: 허용하지 않음(400)
- [x] P-13 depositpaid 문자열: 원본 `false`로 확인한 결과 truthy 변환 결함으로 확정 (정책 질문 아님)
- [x] 빈 이름 결정에 맞춰 스키마에 `minLength: 1` 추가(firstname, lastname), POST에도 빈 이름 경계값 케이스 추가 (D-4)
- [x] Newman JSON 리포트(`-r json`)와 데이터 파일로 데이터셋 시트 자동 생성 (`npm run docs:testcase`)
- [x] 로그인 계정 정보를 Environment 변수(`username`, `password`)로 분리
- [x] 데이터 파일(JSON)로 입력값 케이스를 반복 실행하는 데이터 기반 테스트
- [x] 03-Regression 중 데이터 파일과 겹치는 입력값 케이스(Bug-2, 3, 5, 6, 7, 10) 정리
- [x] depositpaid 빈 문자열(`""`) 케이스로 boolean 변환 규칙 확정 (빈 문자열만 false)
- [x] PATCH 부분 수정 데이터 기반 테스트 (재조회로 저장 결과 비교)
- [x] 07 폴더 예약 생성 body의 depositpaid를 `false`로 바꿔, 문자열 값이 무시되는지 변환되는지 구분 → 변환으로 확인
- [x] 07 폴더에 행마다 생성한 예약을 삭제하는 정리 요청 추가
- [x] 02-Flow 예약 변경 요청에 상태 코드 검증 추가
- [x] 공용 서버 초기화로 인한 일시적 실패 대응: 실패한 부분만 자동 재실행, 재실행 통과는 RETRY_OK(통과 + 경고)
- [x] 명세에 없는 요청 헤더 정리 (`bookingid` 헤더, GET의 `Content-Type`·`Cookie`, 예약 생성의 `Cookie`)
- [x] 서버 간 통신 테스트 구성: 테스트 대상 reservation-service(별도 레포), 로컬 구성용 Environment, 서비스 응답 스키마, 생성·교차 검증·조회 요청
- [x] 08 ② 교차 검증: 필드 매핑 7개를 표 하나로 정의해 비교 로그와 필드별 테스트 생성, 선택 필드(`request`)는 보낸 경우와 안 보낸 경우 모두 확인
- [x] 08 ③ 고유값 검색으로 생성한 예약 찾기 (포함 여부와 건수), 고유값이 저장되지 않으면 0건인지 확인
- [x] 09 서비스 케이스 테스트: 필수 값 누락, 경계값·동등 분할, 타입 오류, 요청 형식, 필드별 `null`, 이름 공백 60행을 데이터 기반으로 실행
- [x] 호출을 기록하는 중계 서버(`mocks/booking-relay.js`)로 거절 케이스(400)의 예약 API 미호출 확인 (고유값 검색 대신, 모든 케이스를 같은 방법으로)
- [x] 중계 서버로 예약 API 오류 처리(502·503·504) 확인: 장애 걸기(`/_relay/fault`)로 500 응답, 연결 끊김, 지연 4케이스 (10)
- [ ] 확인하지 않은 오류 응답: 예약 API의 503 응답, 200 + HTML, 토큰 없는 인증 응답, 조회·삭제 호출의 장애
- [x] CI에서 예약 API와 reservation-service를 띄워 08·09·10 폴더 실행 (`service-tests.yml`, 테스트 레포와 서비스 레포 push 모두에서 실행)

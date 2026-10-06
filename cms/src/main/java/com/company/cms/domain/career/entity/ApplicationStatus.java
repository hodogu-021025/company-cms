package com.company.cms.domain.career.entity;

// 지원서 진행 상태.
//  TEST_IN_PROGRESS: 이력서를 내는 순간 적성검사가 시작된 상태(30분). 관리자 기본 목록에 안 보인다
//   → 필수를 모두 맞히면 RECEIVED, 아니면(오답·시간 초과·기한 내 미제출) TEST_FAILED
//  RECEIVED 이후는 관리자가 목록에서 ACCEPTED / REJECTED 로 바꾼다
public enum ApplicationStatus {
    TEST_IN_PROGRESS, TEST_FAILED, RECEIVED, ACCEPTED, REJECTED;

    public boolean isTestStage() {
        return this == TEST_IN_PROGRESS || this == TEST_FAILED;
    }

    // 결과가 정해진 상태 (이력서 보관 기간을 이때부터 센다)
    public boolean isDecided() {
        return this == ACCEPTED || this == REJECTED || this == TEST_FAILED;
    }
}

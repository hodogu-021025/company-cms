package com.company.cms.domain.career.entity;

// 지원서 진행 상태.
//  TEST_PENDING: 이력서만 제출, 적성검사 전(관리자 기본 목록에 안 보인다) → 통과하면 RECEIVED, 아니면 TEST_FAILED
//  RECEIVED 이후는 관리자가 목록에서 바꾼다
public enum ApplicationStatus {
    TEST_PENDING, TEST_FAILED, RECEIVED, REVIEWING, ACCEPTED, REJECTED;

    public boolean isTestStage() {
        return this == TEST_PENDING || this == TEST_FAILED;
    }
}

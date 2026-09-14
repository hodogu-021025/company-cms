package com.company.cms.domain.leave.entity;

// 휴가 종류. 반차는 하루 안에서 오전/오후, 병가는 연차에서 빼지 않는다.
public enum LeaveType {
    ANNUAL("연차", false, true), HALF_AM("반차(오전)", true, true), HALF_PM("반차(오후)", true, true), SICK("병가", false, false);

    private final String label;
    private final boolean halfDay;
    private final boolean consumesAnnual;

    LeaveType(String label, boolean halfDay, boolean consumesAnnual) {
        this.label = label;
        this.halfDay = halfDay;
        this.consumesAnnual = consumesAnnual;
    }

    public String label() {
        return label;
    }

    public boolean isHalfDay() {
        return halfDay;
    }

    public boolean consumesAnnual() {
        return consumesAnnual;
    }
}

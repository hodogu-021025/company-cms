package com.company.cms.domain.approval.entity;

// 결재 문서 양식 (1차: 기안서·지출결의서)
public enum ApprovalForm {
    GENERAL("기안서"),
    EXPENSE("지출결의서");

    private final String label;

    ApprovalForm(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}

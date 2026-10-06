package com.company.cms.domain.approval.dto;

import com.company.cms.domain.approval.entity.ApprovalDocument;
import com.company.cms.domain.approval.entity.ApprovalForm;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

// 기안 작성·수정. 지출결의서면 금액·지출일·거래처가 필요하다 (기안서면 무시한다)
public record ApprovalInput(
        @NotNull(message = "양식을 골라주세요.") ApprovalForm form,
        @NotBlank(message = "제목을 입력해주세요.") @Size(max = ApprovalDocument.MAX_TITLE, message = "제목은 200자 이하여야 합니다.") String title,
        @NotBlank(message = "내용을 입력해주세요.") @Size(max = ApprovalDocument.MAX_CONTENT, message = "내용은 10000자 이하여야 합니다.") String content,
        Long amount,
        LocalDate expenseDate,
        @Size(max = ApprovalDocument.MAX_PAYEE, message = "거래처는 100자 이하여야 합니다.") String payee,
        @Size(max = 10, message = "참조자는 10명까지 붙일 수 있습니다.") List<Long> ccUserIds
) {
}

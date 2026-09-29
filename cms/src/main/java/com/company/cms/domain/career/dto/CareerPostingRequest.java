package com.company.cms.domain.career.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

// 공고 만들기·고치기. group·id(주소)는 만들 때만 쓰고, 고칠 때는 주소에서 가져온다 (지원서·문항이 이 키를 가리켜 바꾸지 않는다).
// 주요 업무·자격 요건·우대 사항은 항목 목록. deadline 이 null 이면 상시 채용
public record CareerPostingRequest(
        @Pattern(regexp = "[a-z]{1,20}", message = "직군이 올바르지 않습니다.") String group,
        @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*", message = "공고 주소는 영어 소문자·숫자·하이픈(-)만 쓸 수 있습니다.") @Size(max = 80, message = "공고 주소는 80자까지입니다.") String id,
        @NotBlank(message = "공고 제목을 입력해주세요.") @Size(max = 150, message = "공고 제목은 150자까지입니다.") String title,
        @NotBlank(message = "소속 팀을 입력해주세요.") @Size(max = 50, message = "소속 팀은 50자까지입니다.") String team,
        @NotBlank(message = "고용 형태를 골라주세요.") String employmentType,
        @NotBlank(message = "경력 조건을 입력해주세요.") @Size(max = 100, message = "경력 조건은 100자까지입니다.") String experience,
        @NotBlank(message = "근무지를 입력해주세요.") @Size(max = 100, message = "근무지는 100자까지입니다.") String location,
        @NotNull(message = "게시일을 골라주세요.") LocalDate postedOn,
        LocalDate deadline,
        @NotNull(message = "주요 업무를 입력해주세요.") @Size(min = 1, max = 20, message = "주요 업무는 1개에서 20개까지 적을 수 있습니다.") List<@NotBlank(message = "빈 항목이 있습니다.") @Size(max = 300, message = "항목 하나는 300자까지입니다.") String> responsibilities,
        @NotNull(message = "자격 요건을 입력해주세요.") @Size(min = 1, max = 20, message = "자격 요건은 1개에서 20개까지 적을 수 있습니다.") List<@NotBlank(message = "빈 항목이 있습니다.") @Size(max = 300, message = "항목 하나는 300자까지입니다.") String> requirements,
        @NotNull(message = "우대 사항을 입력해주세요.") @Size(max = 20, message = "우대 사항은 20개까지 적을 수 있습니다.") List<@NotBlank(message = "빈 항목이 있습니다.") @Size(max = 300, message = "항목 하나는 300자까지입니다.") String> preferred,
        @Min(value = 0, message = "순서는 0 이상이어야 합니다.") Integer sortOrder
) {
}

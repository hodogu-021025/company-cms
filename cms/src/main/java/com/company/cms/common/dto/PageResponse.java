package com.company.cms.common.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/**
 * 번호 기반 페이지 응답. Spring Data 의 Page 를 그대로 직렬화하면 프론트가 쓰지 않는 필드(pageable, sort …)가
 * 잔뜩 섞이고 버전에 따라 모양이 바뀌므로, 화면에 필요한 다섯 값만 고정된 형태로 내려준다.
 *
 * @param page 0부터 시작하는 현재 페이지 번호
 */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {

    public static <E, T> PageResponse<T> from(Page<E> page, Function<E, T> mapper) {
        return new PageResponse<>(
                page.getContent().stream().map(mapper).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages());
    }
}

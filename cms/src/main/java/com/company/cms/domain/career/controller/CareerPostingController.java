package com.company.cms.domain.career.controller;

import com.company.cms.domain.career.dto.CareerPostingResponse;
import com.company.cms.domain.career.service.CareerPostingService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

// 채용공고 공개 조회. 로그인 없이 누구나 (SecurityConfig 에서 GET 허용)
@RestController
@RequestMapping("/api/careers/postings")
@RequiredArgsConstructor
public class CareerPostingController {

    private final CareerPostingService service;

    @GetMapping
    public ResponseEntity<List<CareerPostingResponse>> list(@RequestParam(required = false) String group) {
        return ResponseEntity.ok(service.publicList(group));
    }

    @GetMapping("/{group}/{id}")
    public ResponseEntity<CareerPostingResponse> get(@PathVariable String group, @PathVariable String id) {
        return ResponseEntity.ok(service.publicGet(group, id));
    }
}

package com.company.cms.domain.log.service;

import com.company.cms.common.util.IpMaskingUtil;
import com.company.cms.domain.log.entity.AccessLog;
import com.company.cms.domain.log.repository.AccessLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AccessLogService {

    private final AccessLogRepository accessLogRepository;

    @Async
    @Transactional
    public void record(String ipAddress, String userAgent, String requestUri) {
        AccessLog accessLog = AccessLog.builder()
                .ipAddress(IpMaskingUtil.mask(ipAddress))
                .userAgent(userAgent)
                .requestUri(requestUri)
                .build();

        accessLogRepository.save(accessLog);
    }
}

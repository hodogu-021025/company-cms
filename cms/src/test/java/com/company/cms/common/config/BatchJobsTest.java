package com.company.cms.common.config;

import com.company.cms.domain.attendance.service.AttendanceService;
import com.company.cms.domain.career.service.AptitudeTestService;
import com.company.cms.domain.holiday.HolidayService;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.user.service.EmailVerificationService;
import com.company.cms.domain.user.service.RefreshTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

// 예약 작업 묶음은 app.batch-jobs.enabled 로 켜고 끈다: 운영(설정 없음, 기본값)은 켜지고 개발 PC(false)는 아예 만들지 않는다
class BatchJobsTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withBean(AttendanceService.class, () -> mock(AttendanceService.class))
            .withBean(AptitudeTestService.class, () -> mock(AptitudeTestService.class))
            .withBean(HolidayService.class, () -> mock(HolidayService.class))
            .withBean(EmailVerificationService.class, () -> mock(EmailVerificationService.class))
            .withBean(NotificationService.class, () -> mock(NotificationService.class))
            .withBean(RefreshTokenService.class, () -> mock(RefreshTokenService.class))
            .withBean(com.company.cms.domain.career.service.CareerApplicationService.class,
                    () -> mock(com.company.cms.domain.career.service.CareerApplicationService.class))
            .withBean(com.company.cms.domain.chat.service.ChatQuestionService.class,
                    () -> mock(com.company.cms.domain.chat.service.ChatQuestionService.class))
            .withBean(com.company.cms.domain.billing.BillingService.class,
                    () -> mock(com.company.cms.domain.billing.BillingService.class))
            .withBean(com.company.cms.domain.log.service.AccessLogService.class,
                    () -> mock(com.company.cms.domain.log.service.AccessLogService.class))
            .withBean(com.company.cms.common.storage.FileDeletionRetryService.class,
                    () -> mock(com.company.cms.common.storage.FileDeletionRetryService.class))
            .withUserConfiguration(BatchJobs.class);

    @Test
    void 설정이_없으면_켜지고_각_작업은_해당_서비스를_부른다() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(BatchJobs.class);
            BatchJobs jobs = context.getBean(BatchJobs.class);
            jobs.autoClockOut();
            jobs.autoEndOvertime();
            jobs.expireAptitudeTests();
            jobs.syncHolidays();
            jobs.purgeEmailVerifications();
            jobs.purgeOldNotifications();
            jobs.purgeRefreshTokens();
            jobs.purgeExpiredResumes();
            jobs.purgeChatQuestions();
            jobs.renewSubscriptions();
            jobs.purgeAccessLogs();
            jobs.retryFileDeletions();
            verify(context.getBean(AttendanceService.class)).autoClockOut();
            verify(context.getBean(AttendanceService.class)).autoEndOvertime();
            verify(context.getBean(AptitudeTestService.class)).expireOverdue();
            verify(context.getBean(HolidayService.class)).syncMonthly();
            verify(context.getBean(EmailVerificationService.class)).purgeStale();
            verify(context.getBean(NotificationService.class)).purgeOldRead();
            verify(context.getBean(RefreshTokenService.class)).purgeExpired();
            verify(context.getBean(com.company.cms.domain.career.service.CareerApplicationService.class)).purgeExpiredResumes();
            verify(context.getBean(com.company.cms.domain.chat.service.ChatQuestionService.class)).purgeOld();
            verify(context.getBean(com.company.cms.domain.billing.BillingService.class)).renewDue();
            verify(context.getBean(com.company.cms.domain.log.service.AccessLogService.class)).purgeOld();
            verify(context.getBean(com.company.cms.common.storage.FileDeletionRetryService.class)).retryAll();
        });
    }

    @Test
    void 끄면_예약_작업_묶음을_만들지_않는다() {
        runner.withPropertyValues("app.batch-jobs.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(BatchJobs.class));
    }
}

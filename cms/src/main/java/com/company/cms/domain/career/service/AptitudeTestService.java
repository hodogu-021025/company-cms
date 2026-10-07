package com.company.cms.domain.career.service;

import com.company.cms.common.tx.AfterTransaction;
import com.company.cms.domain.career.dto.AptitudeReviewResponse;
import com.company.cms.domain.career.dto.AptitudeTestView;
import com.company.cms.domain.career.entity.ApplicationStatus;
import com.company.cms.domain.career.entity.AptitudeAttempt;
import com.company.cms.domain.career.entity.AptitudeQuestion;
import com.company.cms.domain.career.entity.CareerApplication;
import com.company.cms.domain.career.mail.CareerMailer;
import com.company.cms.domain.career.repository.AptitudeAttemptRepository;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// 채용 적성검사. 이력서를 내는 순간 시작되어(TEST_IN_PROGRESS) 한 번 응시하고, 서버가 채점한다.
//  - 필수 문항을 하나라도 틀리면 불합격, 선택 문항은 맞힌 만큼 가산점(관리자 목록에서 비교용)
//  - 제한 시간 30분. 시작 시각과 만료 시각을 서버가 기록하므로 새로고침해도 시간이 다시 차지 않는다
//  - 응시 기한은 공고 마감일(그날 23:59:59까지). 마감이 30분 안이면 만료도 그만큼 당겨진다. 상시 공고는 기한이 없다
//  - 재응시 없음: 지원서 하나에 응시 한 번(DB 유일 제약), 같은 공고·같은 채용 기간 재지원도 막혀 있다
@Service
@RequiredArgsConstructor
public class AptitudeTestService {

    public static final int TIME_LIMIT_MINUTES = 30;
    // 네트워크 지연으로 만료 직후 도착한 제출은 받아 준다
    static final Duration SUBMIT_GRACE = Duration.ofSeconds(30);
    public static final String NOT_TAKEN = "NOT_TAKEN";
    public static final String NO_QUESTIONS_MESSAGE = "출제할 적성검사 문항이 없습니다. 채용 담당자에게 문의해주세요.";

    private final CareerApplicationRepository applicationRepository;
    private final AptitudeQuestionRepository questionRepository;
    private final AptitudeAttemptRepository attemptRepository;
    private final CareerMailer mailer;
    private final Clock clock;
    // 마감 지난 미응시 지원서를 정리하기 직전에 그 행을 잠그고 다시 읽는다 (failUntaken)
    private final EntityManager entityManager;

    // 화면 상태. 시간이 지났는데 제출되지 않은 응시는 여기서도 불합격으로 마무리한다 (정리 작업을 기다리지 않게).
    // 응시 기록이 없는 검사 중 지원서(검사가 제출과 함께 시작되기 전에 낸 옛 지원서)는 여기서 시작한다
    @Transactional
    public AptitudeTestView view(Long applicationId, Long userId) {
        CareerApplication application = ownApplication(applicationId, userId);
        LocalDateTime now = LocalDateTime.now(clock);
        // 시간이 지나 여기서 마무리할 수도 있어, 제출과 겹치지 않게 잠그고 읽는다
        AptitudeAttempt attempt = attemptRepository.findForUpdate(applicationId).orElse(null);
        if (attempt == null) {
            if (application.getStatus() != ApplicationStatus.TEST_IN_PROGRESS) {
                return notTaken(application, now);
            }
            if (pastDeadline(application, now)) {
                failUntaken(application);
                return notTaken(application, now);
            }
            attempt = begin(application, now);
        }
        if (!attempt.isFinished() && now.isAfter(attempt.getExpiresAt().plus(SUBMIT_GRACE))) {
            finish(attempt, Map.of(), now, AptitudeAttempt.TIME_OVER);
        }
        return attempt.isFinished() ? result(application, attempt, now) : inProgress(application, attempt, now);
    }

    // 지원을 받기 전에: 이 공고 지원자에게 낼 활성 문항이 있는지 (없으면 이력서를 올리기 전에 거절한다)
    @Transactional(readOnly = true)
    public void assertQuestionsAvailable(String group, String postingId) {
        if (questionRepository.findActiveForPosting(group, postingId).isEmpty()) {
            throw new IllegalArgumentException(NO_QUESTIONS_MESSAGE);
        }
    }

    // 이력서를 낸 순간 검사를 시작한다 (CareerApplicationService.submit 이 같은 트랜잭션에서 부른다)
    @Transactional
    public void beginForNewApplication(CareerApplication application) {
        begin(application, LocalDateTime.now(clock));
    }

    // 응시 시작: 문항을 섞어 출제하되 필수 문항을 앞에, 가산점 문항을 뒤에 둔다. 만료 시각은 30분 뒤 (공고 마감이 더 이르면 그때까지)
    private AptitudeAttempt begin(CareerApplication application, LocalDateTime now) {
        List<AptitudeQuestion> questions = new ArrayList<>(questionRepository.findActiveForPosting(application.getPostingGroup(), application.getPostingId()));
        if (questions.isEmpty()) {
            throw new IllegalArgumentException(NO_QUESTIONS_MESSAGE);
        }
        Collections.shuffle(questions);
        // 섞은 순서는 무리 안에서만 유지하고(안정 정렬), 필수를 위로 올린다
        questions.sort(Comparator.comparing(AptitudeQuestion::isRequired).reversed());
        LocalDateTime expiresAt = now.plusMinutes(TIME_LIMIT_MINUTES);
        LocalDateTime deadlineEnd = deadlineEnd(application);
        if (deadlineEnd != null && deadlineEnd.isBefore(expiresAt)) {
            expiresAt = deadlineEnd;
        }
        List<Long> questionIds = questions.stream().map(AptitudeQuestion::getId).toList();
        AptitudeAttempt attempt = attemptRepository.save(new AptitudeAttempt(application, questionIds, now, expiresAt));
        // 출제한 문항은 이제 보기·정답을 고칠 수 없다
        questionRepository.markServed(questionIds);
        return attempt;
    }

    // 답안 제출·채점. 통과하면 지원서가 접수(RECEIVED)되고 접수 확인 메일, 아니면 TEST_FAILED 와 결과 메일
    @Transactional
    public AptitudeTestView submit(Long applicationId, Long userId, Map<Long, Integer> answers) {
        CareerApplication application = ownApplication(applicationId, userId);
        // 잠그고 읽어 같은 응시를 동시에 두 번 제출해도 한 번만 채점한다 (뒤의 요청은 "이미 제출" 안내를 받는다)
        AptitudeAttempt attempt = attemptRepository.findForUpdate(applicationId)
                .orElseThrow(() -> new IllegalArgumentException("적성검사를 먼저 시작해주세요."));
        LocalDateTime now = LocalDateTime.now(clock);
        if (attempt.isFinished()) {
            throw new IllegalArgumentException("이미 제출한 적성검사입니다. 재응시는 할 수 없습니다.");
        }
        boolean late = now.isAfter(attempt.getExpiresAt().plus(SUBMIT_GRACE));
        finish(attempt, late ? Map.of() : answers, now, late ? AptitudeAttempt.TIME_OVER : null);
        return result(application, attempt, now);
    }

    // 관리자용 답안 보기: 출제 순서대로 문항·지원자의 답·정답. 제출된 응시만 (진행 중이거나 응시 전이면 없음)
    @Transactional(readOnly = true)
    public AptitudeReviewResponse review(Long applicationId) {
        AptitudeAttempt attempt = attemptRepository.findByApplicationId(applicationId)
                .filter(AptitudeAttempt::isFinished)
                .orElseThrow(() -> new EntityNotFoundException("제출된 적성검사 답안이 없습니다."));
        Map<Long, AptitudeQuestion> byId = questionRepository.findAllById(attempt.questionIdList()).stream()
                .collect(Collectors.toMap(AptitudeQuestion::getId, Function.identity()));
        List<AptitudeQuestion> questions = attempt.questionIdList().stream().map(byId::get).filter(q -> q != null).toList();
        return AptitudeReviewResponse.from(attempt, questions);
    }

    // 10분마다: 시간이 지난 미제출 응시와, 마감이 지나도록 시작하지 않은 지원서를 불합격으로 정리한다
    @Transactional
    public void expireOverdue() {
        LocalDateTime now = LocalDateTime.now(clock);
        for (AptitudeAttempt attempt : attemptRepository.findUnfinishedExpiredBefore(now.minus(SUBMIT_GRACE))) {
            finish(attempt, Map.of(), now, AptitudeAttempt.TIME_OVER);
        }
        for (CareerApplication application : applicationRepository.findUntakenPastDeadline(now.toLocalDate())) {
            failUntaken(application);
        }
    }

    // 채점. failReason 이 주어지면(시간 초과) 채점 결과와 상관없이 불합격
    private void finish(AptitudeAttempt attempt, Map<Long, Integer> answers, LocalDateTime now, String forcedFailReason) {
        Map<Long, AptitudeQuestion> byId = questionRepository.findAllById(attempt.questionIdList()).stream()
                .collect(Collectors.toMap(AptitudeQuestion::getId, Function.identity()));
        Map<Long, Integer> kept = new HashMap<>();
        int requiredTotal = 0, requiredCorrect = 0, bonusTotal = 0, bonusScore = 0;
        for (Long questionId : attempt.questionIdList()) {
            AptitudeQuestion question = byId.get(questionId);
            if (question == null) continue; // 출제 뒤 지워진 문항은 채점에서 뺀다
            Integer choice = answers.get(questionId);
            if (choice != null) kept.put(questionId, choice);
            if (question.isRequired()) {
                requiredTotal++;
                if (question.isCorrect(choice)) requiredCorrect++;
            } else {
                bonusTotal += question.getPoints();
                if (question.isCorrect(choice)) bonusScore += question.getPoints();
            }
        }
        String failReason = forcedFailReason != null ? forcedFailReason
                : requiredCorrect < requiredTotal ? AptitudeAttempt.WRONG_REQUIRED : null;
        // 시간 초과로 끝낸 응시는 제한 시각에 끝난 것으로 적는다 (정리 작업이 돈 시각을 적으면 "걸린 시간"이 40분·몇 시간으로 보였다)
        LocalDateTime submittedAt = AptitudeAttempt.TIME_OVER.equals(failReason) && now.isAfter(attempt.getExpiresAt()) ? attempt.getExpiresAt() : now;
        attempt.finish(kept, submittedAt, requiredTotal, requiredCorrect, bonusTotal, bonusScore, failReason);

        CareerApplication application = attempt.getApplication();
        // 메일은 결과가 저장된 뒤에 보낸다 (저장이 되돌려졌는데 메일만 나가지 않게). 탈퇴한 지원자에게는 보내지 않는다
        String email = application.getApplicantEmail();
        String name = application.getApplicantName();
        String title = application.getPostingTitle();
        boolean mail = !application.isWithdrawn();
        if (failReason == null) {
            application.changeStatus(ApplicationStatus.RECEIVED, now);
            if (mail) AfterTransaction.afterCommit(() -> mailer.sendReceived(email, name, title));
        } else {
            application.changeStatus(ApplicationStatus.TEST_FAILED, now);
            if (mail) AfterTransaction.afterCommit(() -> mailer.sendTestFailed(email, name, title, failReason));
        }
    }

    // 마감이 지나도록 시작하지 않은 지원서를 불합격 처리하고 메일을 보낸다. 운영 서버와 (예약 작업을 켠) 다른 서버, 또는 지원자의
    // 검사 화면이 같은 지원서를 동시에 정리하면 메일이 두 번 갈 수 있어, 행을 잠그고 최신 상태를 다시 읽은 뒤 확인한다
    // (먼저 정리한 쪽이 커밋할 때까지 기다렸다가 TEST_FAILED 를 보고 건너뛴다)
    private void failUntaken(CareerApplication application) {
        entityManager.refresh(application, LockModeType.PESSIMISTIC_WRITE);
        if (application.getStatus() != ApplicationStatus.TEST_IN_PROGRESS) return;
        application.changeStatus(ApplicationStatus.TEST_FAILED, LocalDateTime.now(clock));
        if (application.isWithdrawn()) return;
        String email = application.getApplicantEmail();
        String name = application.getApplicantName();
        String title = application.getPostingTitle();
        AfterTransaction.afterCommit(() -> mailer.sendTestFailed(email, name, title, NOT_TAKEN));
    }

    private CareerApplication ownApplication(Long applicationId, Long userId) {
        CareerApplication application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new EntityNotFoundException("지원서를 찾을 수 없습니다."));
        if (!application.isOwnedBy(userId)) {
            throw new AccessDeniedException("본인 지원서의 적성검사만 볼 수 있습니다.");
        }
        return application;
    }

    private static LocalDateTime deadlineEnd(CareerApplication application) {
        LocalDate deadline = application.getPostingDeadline();
        return deadline == null ? null : deadline.atTime(LocalTime.MAX);
    }

    private static boolean pastDeadline(CareerApplication application, LocalDateTime now) {
        LocalDateTime end = deadlineEnd(application);
        return end != null && now.isAfter(end);
    }

    // 응시 기록 없이 끝난 지원서: 기한 내 미응시로 불합격했거나, 적성검사 도입 전에 접수된 옛 지원서(검사 없이 통과한 것으로 본다)
    private AptitudeTestView notTaken(CareerApplication application, LocalDateTime now) {
        List<AptitudeQuestion> questions = questionRepository.findActiveForPosting(application.getPostingGroup(), application.getPostingId());
        int required = (int) questions.stream().filter(AptitudeQuestion::isRequired).count();
        boolean failed = application.getStatus() == ApplicationStatus.TEST_FAILED;
        return new AptitudeTestView(failed ? "FAILED" : "PASSED", application.getPostingTitle(), application.getPostingDeadline(), TIME_LIMIT_MINUTES,
                required, questions.size() - required, null, null, now, failed ? NOT_TAKEN : null);
    }

    private AptitudeTestView inProgress(CareerApplication application, AptitudeAttempt attempt, LocalDateTime now) {
        Map<Long, AptitudeQuestion> byId = questionRepository.findAllById(attempt.questionIdList()).stream()
                .collect(Collectors.toMap(AptitudeQuestion::getId, Function.identity()));
        List<AptitudeTestView.Question> questions = attempt.questionIdList().stream()
                .map(byId::get)
                .filter(q -> q != null)
                .map(q -> new AptitudeTestView.Question(q.getId(), q.getQuestion(), q.choiceList(), q.isRequired(), q.getPoints()))
                .toList();
        int required = (int) questions.stream().filter(AptitudeTestView.Question::required).count();
        return new AptitudeTestView("IN_PROGRESS", application.getPostingTitle(), application.getPostingDeadline(), TIME_LIMIT_MINUTES,
                required, questions.size() - required, questions, attempt.getExpiresAt(), now, null);
    }

    private static AptitudeTestView result(CareerApplication application, AptitudeAttempt attempt, LocalDateTime now) {
        boolean passed = Boolean.TRUE.equals(attempt.getPassed());
        return new AptitudeTestView(passed ? "PASSED" : "FAILED", application.getPostingTitle(), application.getPostingDeadline(),
                TIME_LIMIT_MINUTES, attempt.getRequiredTotal(), 0, null, attempt.getExpiresAt(), now, attempt.getFailReason());
    }
}

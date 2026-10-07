package com.company.cms.common.exception;

import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.BindException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.Map;
import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    // 로그인 실패/계정 잠금/비활성 등 인증 계열 예외는 전부 401. 개별 클래스를 나열하면
    // 새 예외 타입이 생겼을 때 아래 500 폴백으로 새어 나가므로 상위 타입으로 잡는다.
    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<Map<String, String>> handleAuthentication(AuthenticationException e) {
        return respond(HttpStatus.UNAUTHORIZED, e.getMessage(), "인증에 실패했습니다.");
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleAccessDenied(AccessDeniedException e) {
        return respond(HttpStatus.FORBIDDEN, e.getMessage(), "접근 권한이 없습니다.");
    }

    @ExceptionHandler(EntityNotFoundException.class)
    public ResponseEntity<Map<String, String>> handleNotFound(EntityNotFoundException e) {
        return respond(HttpStatus.NOT_FOUND, e.getMessage(), "요청한 데이터를 찾을 수 없습니다.");
    }

    @ExceptionHandler(TooManyRequestsException.class)
    public ResponseEntity<Map<String, String>> handleTooManyRequests(TooManyRequestsException e) {
        return respond(HttpStatus.TOO_MANY_REQUESTS, e.getMessage(), "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.");
    }

    // 고유 제약 등 DB 무결성 위반(대개 같은 요청이 동시에 두 번 들어온 경우). 500 대신 다시 시도하라고 안내한다
    // 동시 수정 방지(@Version)에 걸렸다: 다른 사람(또는 예약 작업)이 먼저 고쳤다
    @ExceptionHandler(org.springframework.orm.ObjectOptimisticLockingFailureException.class)
    public ResponseEntity<Map<String, String>> handleOptimisticLock(org.springframework.orm.ObjectOptimisticLockingFailureException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "다른 곳에서 먼저 바뀌었습니다. 새로고침한 뒤 다시 시도해주세요."));
    }

    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, String>> handleDataIntegrity(org.springframework.dao.DataIntegrityViolationException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "이미 처리된 요청과 겹쳐 저장하지 못했습니다. 새로고침한 뒤 다시 시도해주세요."));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleBadRequest(IllegalArgumentException e) {
        return respond(HttpStatus.BAD_REQUEST, e.getMessage(), "잘못된 요청입니다.");
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleValidation(MethodArgumentNotValidException e) {
        String message = e.getBindingResult().getFieldErrors().stream()
                .map(err -> err.getField() + ": " + err.getDefaultMessage())
                .collect(Collectors.joining(", "));
        return respond(HttpStatus.BAD_REQUEST, message, "입력값이 올바르지 않습니다.");
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadable(HttpMessageNotReadableException e) {
        return respond(HttpStatus.BAD_REQUEST, "요청 본문을 읽을 수 없습니다. JSON 형식을 확인해주세요.", null);
    }

    // 경로변수/쿼리 파라미터 타입 불일치(예: /inquiries/abc)와 폼 바인딩 실패는 ErrorResponse를 구현하지
    // 않아서 아래 최종 폴백에 잡히면 500이 돼버린다. 스프링 기본 처리와 같이 400으로 고정한다.
    @ExceptionHandler({TypeMismatchException.class, BindException.class})
    public ResponseEntity<Map<String, String>> handleBinding(Exception e) {
        return respond(HttpStatus.BAD_REQUEST, "요청 값의 형식이 올바르지 않습니다.", null);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> handleUploadTooLarge(MaxUploadSizeExceededException e) {
        return respond(HttpStatus.CONTENT_TOO_LARGE, "업로드 용량 제한(파일당 20MB, 요청당 20MB)을 초과했습니다.", null);
    }

    // SSE 스트림처럼 비동기로 이어 쓰는 응답 도중에 브라우저가 연결을 끊은 경우(탭 닫기·새로고침·Ctrl+C).
    // 서버 오류가 아니고, 응답을 쓸 곳도 없다. 아래 최종 폴백에 맡기면 연결이 끊길 때마다 ERROR 로그와 스택이 쌓이고,
    // 끊긴 text/event-stream 응답에 JSON 을 쓰려다 "No converter" 경고가 한 번 더 난다. 그래서 아무것도 쓰지 않는다(void).
    // 끊긴 연결의 정리는 IntranetStreamRegistry 가 컨테이너 알림(onError/onCompletion)으로 따로 한다.
    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void handleClientDisconnected(AsyncRequestNotUsableException e) {
        log.debug("클라이언트가 비동기 응답 중에 연결을 끊었습니다: {}", e.getMessage());
    }

    // 위에서 못 잡은 모든 예외의 최종 폴백. 스택트레이스나 내부 클래스명이 응답으로 새지 않게 하고,
    // 원인은 서버 로그에만 남긴다. 스프링이 상태 코드를 이미 정해둔 예외(404/405/415 등)는 그 코드를 유지한다.
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handleUnexpected(Exception e) {
        if (e instanceof ErrorResponse errorResponse) {
            HttpStatusCode status = errorResponse.getStatusCode();
            if (status.is5xxServerError()) {
                log.error("스프링이 {}로 매핑한 예외", status, e);
            }
            return respond(status, messageFor(status), null);
        }
        log.error("처리되지 않은 예외", e);
        return respond(HttpStatus.INTERNAL_SERVER_ERROR, "서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해주세요.", null);
    }

    private static String messageFor(HttpStatusCode status) {
        if (status.equals(HttpStatus.NOT_FOUND)) return "요청한 경로를 찾을 수 없습니다.";
        if (status.equals(HttpStatus.METHOD_NOT_ALLOWED)) return "지원하지 않는 HTTP 메서드입니다.";
        if (status.equals(HttpStatus.UNSUPPORTED_MEDIA_TYPE)) return "지원하지 않는 요청 형식입니다.";
        if (status.is4xxClientError()) return "잘못된 요청입니다.";
        return "서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해주세요.";
    }

    // Map.of는 null 값을 허용하지 않아, 메시지 없는 예외가 오면 핸들러 안에서 다시 NPE가 터져 500이 된다.
    private static ResponseEntity<Map<String, String>> respond(HttpStatusCode status, String message, String fallback) {
        String safeMessage = (message == null || message.isBlank()) ? fallback : message;
        return ResponseEntity.status(status).body(Map.of("message", safeMessage == null ? "" : safeMessage));
    }
}

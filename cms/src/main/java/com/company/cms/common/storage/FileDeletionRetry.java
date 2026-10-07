package com.company.cms.common.storage;

import com.company.cms.common.entity.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 지우지 못한 파일 하나 (V60). DB 의 기록은 이미 지워져 파일 위치를 아는 곳이 여기뿐이다
@Entity
@Table(name = "file_deletion_retries")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FileDeletionRetry extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "retry_id")
    private Long id;

    @Column(name = "stored_url", length = 500, nullable = false, unique = true)
    private String storedUrl;

    @Column(name = "attempts", nullable = false)
    private int attempts;

    public FileDeletionRetry(String storedUrl) {
        this.storedUrl = storedUrl;
        this.attempts = 1;
    }

    public void failedAgain() {
        this.attempts++;
    }
}

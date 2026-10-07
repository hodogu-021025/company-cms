package com.company.cms.common.storage;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FileDeletionRetryRepository extends JpaRepository<FileDeletionRetry, Long> {

    Optional<FileDeletionRetry> findByStoredUrl(String storedUrl);
}

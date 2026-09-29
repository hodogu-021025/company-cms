package com.company.cms.domain.notification.repository;

import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    // 아직 읽지 않은 알림, 최신이 먼저 (user_id, read_at 인덱스를 탄다)
    // 읽은 지 오래된 알림 정리 (NotificationService.purgeOldRead). 안 읽은 알림은 남긴다
    @org.springframework.data.jpa.repository.Modifying
    @Query("DELETE FROM Notification n WHERE n.readAt IS NOT NULL AND n.readAt < :before")
    int deleteReadBefore(@Param("before") java.time.LocalDateTime before);

    @Query("SELECT n FROM Notification n WHERE n.user.id = :userId AND n.readAt IS NULL ORDER BY n.id DESC")
    List<Notification> findUnread(@Param("userId") Long userId, Pageable pageable);

    // 본인 알림만 찾는다 (남의 알림 id 로는 404)
    @Query("SELECT n FROM Notification n WHERE n.id = :id AND n.user.id = :userId")
    Optional<Notification> findOwned(@Param("id") Long id, @Param("userId") Long userId);

    @Query("SELECT COUNT(n) FROM Notification n WHERE n.user.id = :userId AND n.readAt IS NULL AND n.type IN :types")
    long countUnreadOfTypes(@Param("userId") Long userId, @Param("types") Collection<NotificationType> types);

    // 대량 UPDATE 들은 먼저 flush 한다: 같은 요청 안에서 바뀐 다른 엔티티(채팅 읽음 위치 등)가 쓰이기 전에 사라지지 않게.
    // 뒤따르는 코드가 이미 읽어 둔 엔티티를 계속 쓰므로(채팅 메시지 응답 등) 영속성 컨텍스트는 비우지 않는다.

    // 모두 읽음: 원격 DB 왕복 한 번
    @Modifying(flushAutomatically = true)
    @Query("UPDATE Notification n SET n.readAt = :at WHERE n.user.id = :userId AND n.readAt IS NULL")
    int markAllRead(@Param("userId") Long userId, @Param("at") LocalDateTime at);

    // 특정 종류(휴가 알림)만 읽음
    @Modifying(flushAutomatically = true)
    @Query("UPDATE Notification n SET n.readAt = :at WHERE n.user.id = :userId AND n.readAt IS NULL AND n.type IN :types")
    int markReadOfTypes(@Param("userId") Long userId, @Param("types") Collection<NotificationType> types, @Param("at") LocalDateTime at);
}

package net.jqube.server.repositories;

import net.jqube.server.models.github.GitHubWebhookDelivery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface GitHubWebhookDeliveryRepository extends JpaRepository<GitHubWebhookDelivery, UUID> {

    Optional<GitHubWebhookDelivery> findByDeliveryGuid(String deliveryGuid);

    boolean existsByDeliveryGuid(String deliveryGuid);

    Page<GitHubWebhookDelivery> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Page<GitHubWebhookDelivery> findByEventTypeOrderByCreatedAtDesc(String eventType, Pageable pageable);

    Page<GitHubWebhookDelivery> findByRepositoryFullNameOrderByCreatedAtDesc(String repositoryFullName, Pageable pageable);
}

package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.WebhookRegistration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WebhookRegistrationRepository extends JpaRepository<WebhookRegistration, UUID> {
    Optional<WebhookRegistration> findByPipelineId(UUID pipelineId);
    List<WebhookRegistration> findByRepositoryFullName(String repositoryFullName);
    Optional<WebhookRegistration> findByRepositoryFullNameAndExternalWebhookId(String repositoryFullName, String externalWebhookId);
    void deleteByPipelineId(UUID pipelineId);
}

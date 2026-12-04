package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "remediation_campaign_changes",
        indexes = {
                @Index(name = "idx_remediation_campaign_changes_campaign", columnList = "campaign_id")
        }
)
public class RemediationCampaignChange {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "campaign_id", nullable = false)
    private RemediationCampaign campaign;

    @Column(name = "file_path", nullable = false, length = 1000)
    private String filePath;

    @Column(name = "change_type", nullable = false, length = 50)
    @Builder.Default
    private String changeType = "MODIFY";

    @Column(name = "original_content_hash", length = 64)
    private String originalContentHash;

    @Column(name = "new_content_hash", length = 64)
    private String newContentHash;

    @Column(name = "unified_diff", nullable = false, columnDefinition = "TEXT")
    private String unifiedDiff;

    @Column(name = "patch_status", nullable = false, length = 50)
    @Builder.Default
    private String patchStatus = "PENDING";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}

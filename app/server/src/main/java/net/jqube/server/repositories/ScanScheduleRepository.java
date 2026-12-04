package net.jqube.server.repositories;

import net.jqube.server.models.scans.ScanSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ScanScheduleRepository extends JpaRepository<ScanSchedule, UUID> {

    Optional<ScanSchedule> findByQubeId(UUID qubeId);

    List<ScanSchedule> findByEnabledTrueAndNextRunAtBefore(Instant timestamp);
}

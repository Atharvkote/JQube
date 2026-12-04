package net.jqube.server.services.github.impls;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.constants.GithubConstants;
import net.jqube.server.exceptions.auth.GithubAuthenticationException;
import net.jqube.server.exceptions.qube.AccessDeniedException;
import net.jqube.server.services.github.GitHubClientService;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class GitHubClientServiceImpl implements GitHubClientService {

    private final RestClient restClient;

    @Override
    public Map<String, Object> verifyRepositoryAccess(String owner, String repo, String token) {
        String uri = String.format("%s/repos/%s/%s", GithubConstants.API_BASE_URL, owner, repo);
        try {
            JsonNode response = restClient.get()
                    .uri(uri)
                    .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                    .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                    .retrieve()
                    .body(JsonNode.class);

            if (response == null) {
                throw new IllegalStateException("Empty response received from GitHub API for repository " + owner + "/" + repo);
            }

            boolean canPush = false;
            boolean canPull = false;
            boolean canAdmin = false;

            if (response.has("permissions")) {
                JsonNode perms = response.get("permissions");
                canPush = perms.has("push") && perms.get("push").asBoolean();
                canPull = perms.has("pull") && perms.get("pull").asBoolean();
                canAdmin = perms.has("admin") && perms.get("admin").asBoolean();
            }

            if (!canPush && !canAdmin) {
                throw new AccessDeniedException(String.format(
                        "GitHub account does not have write (push) permission to repository %s/%s", owner, repo));
            }

            Map<String, Object> details = new HashMap<>();
            details.put("id", response.has("id") ? response.get("id").asLong() : null);
            details.put("fullName", response.has("full_name") ? response.get("full_name").asText() : owner + "/" + repo);
            details.put("defaultBranch", response.has("default_branch") ? response.get("default_branch").asText() : "main");
            details.put("private", response.has("private") && response.get("private").asBoolean());
            details.put("canPush", canPush);
            details.put("canAdmin", canAdmin);
            return details;

        } catch (HttpClientErrorException.Unauthorized ue) {
            log.error("GitHub API unauthorized for repo {}/{}: token revoked or invalid", owner, repo);
            throw new GithubAuthenticationException("GitHub access token is invalid or has expired. Please re-authenticate.");
        } catch (HttpClientErrorException.Forbidden fe) {
            log.error("GitHub API forbidden for repo {}/{}: {}", owner, repo, fe.getMessage());
            throw new AccessDeniedException("Access to GitHub repository " + owner + "/" + repo + " is forbidden or rate limited.");
        } catch (HttpClientErrorException.NotFound nf) {
            log.error("GitHub API not found for repo {}/{}", owner, repo);
            throw new IllegalArgumentException("GitHub repository " + owner + "/" + repo + " does not exist or user lacks read permission.");
        }
    }

    @Override
    public String getBranchSha(String owner, String repo, String branch, String token) {
        String uri = String.format("%s/repos/%s/%s/git/ref/heads/%s", GithubConstants.API_BASE_URL, owner, repo, branch);
        try {
            JsonNode response = restClient.get()
                    .uri(uri)
                    .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                    .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                    .retrieve()
                    .body(JsonNode.class);

            if (response != null && response.has("object") && response.get("object").has("sha")) {
                return response.get("object").get("sha").asText();
            }
            throw new IllegalStateException("Could not resolve SHA for branch " + branch + " in repository " + owner + "/" + repo);
        } catch (HttpClientErrorException.NotFound nf) {
            throw new IllegalArgumentException("Target branch '" + branch + "' was not found in repository " + owner + "/" + repo);
        } catch (HttpClientErrorException.Unauthorized ue) {
            throw new GithubAuthenticationException("GitHub access token is invalid or has expired.");
        }
    }

    @Override
    public void createBranch(String owner, String repo, String branchName, String baseSha, String token) {
        String uri = String.format("%s/repos/%s/%s/git/refs", GithubConstants.API_BASE_URL, owner, repo);
        Map<String, String> body = Map.of(
                "ref", "refs/heads/" + branchName,
                "sha", baseSha
        );

        try {
            restClient.post()
                    .uri(uri)
                    .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Created GitHub branch {} in {}/{} from base {}", branchName, owner, repo, baseSha);
        } catch (HttpClientErrorException.UnprocessableEntity ue) {
            log.warn("Branch {} already exists or cannot be created in {}/{}: {}", branchName, owner, repo, ue.getMessage());
            throw new IllegalStateException("Remediation branch '" + branchName + "' already exists in repository.");
        } catch (HttpClientErrorException.Unauthorized ue) {
            throw new GithubAuthenticationException("GitHub access token is invalid or has expired.");
        }
    }

    @Override
    public String commitFile(String owner, String repo, String branch, String filePath, String content, String message, String token) {
        String uri = String.format("%s/repos/%s/%s/contents/%s", GithubConstants.API_BASE_URL, owner, repo, filePath);

        String existingSha = null;
        try {
            JsonNode existing = restClient.get()
                    .uri(uri + "?ref=" + branch)
                    .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                    .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                    .retrieve()
                    .body(JsonNode.class);

            if (existing != null && existing.has("sha")) {
                existingSha = existing.get("sha").asText();
            }
        } catch (Exception ignored) {
            // File might not exist yet on remote branch
        }

        String base64Content = Base64.getEncoder().encodeToString(content.getBytes(StandardCharsets.UTF_8));

        Map<String, Object> body = new HashMap<>();
        body.put("message", message);
        body.put("content", base64Content);
        body.put("branch", branch);
        if (existingSha != null) {
            body.put("sha", existingSha);
        }

        JsonNode response = restClient.put()
                .uri(uri)
                .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                .body(body)
                .retrieve()
                .body(JsonNode.class);

        if (response != null && response.has("commit") && response.get("commit").has("sha")) {
            return response.get("commit").get("sha").asText();
        }
        return "committed";
    }

    @Override
    public Map<String, Object> createPullRequest(String owner, String repo, String headBranch, String baseBranch, String title, String body, String token) {
        String uri = String.format("%s/repos/%s/%s/pulls", GithubConstants.API_BASE_URL, owner, repo);
        Map<String, String> requestBody = Map.of(
                "title", title,
                "head", headBranch,
                "base", baseBranch,
                "body", body
        );

        JsonNode response = restClient.post()
                .uri(uri)
                .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);

        if (response == null) {
            throw new IllegalStateException("Empty response from GitHub API when creating Pull Request");
        }

        Map<String, Object> result = new HashMap<>();
        result.put("number", response.has("number") ? response.get("number").asInt() : 1);
        result.put("htmlUrl", response.has("html_url") ? response.get("html_url").asText() : "");
        result.put("state", response.has("state") ? response.get("state").asText().toUpperCase() : "OPEN");

        if (response.has("head") && response.get("head").has("sha")) {
            result.put("headSha", response.get("head").get("sha").asText());
        }
        if (response.has("base") && response.get("base").has("sha")) {
            result.put("baseSha", response.get("base").get("sha").asText());
        }

        return result;
    }

    @Override
    public void addLabels(String owner, String repo, int prNumber, List<String> labels, String token) {
        if (labels == null || labels.isEmpty()) return;
        String uri = String.format("%s/repos/%s/%s/issues/%d/labels", GithubConstants.API_BASE_URL, owner, repo, prNumber);
        try {
            restClient.post()
                    .uri(uri)
                    .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                    .body(Map.of("labels", labels))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Added labels {} to PR #{}/{}", labels, prNumber, repo);
        } catch (Exception e) {
            log.warn("Could not add labels {} to PR #{}: {}", labels, prNumber, e.getMessage());
        }
    }

    @Override
    public Map<String, Object> getPullRequest(String owner, String repo, int prNumber, String token) {
        String uri = String.format("%s/repos/%s/%s/pulls/%d", GithubConstants.API_BASE_URL, owner, repo, prNumber);
        JsonNode response = restClient.get()
                .uri(uri)
                .header(GithubConstants.AUTHORIZATION, GithubConstants.BEARER + token)
                .accept(MediaType.parseMediaType(GithubConstants.ACCEPT))
                .retrieve()
                .body(JsonNode.class);

        if (response == null) {
            throw new IllegalArgumentException("Pull Request #" + prNumber + " not found in " + owner + "/" + repo);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("number", response.has("number") ? response.get("number").asInt() : prNumber);
        result.put("htmlUrl", response.has("html_url") ? response.get("html_url").asText() : "");
        result.put("state", response.has("state") ? response.get("state").asText().toUpperCase() : "OPEN");
        result.put("merged", response.has("merged") && response.get("merged").asBoolean());

        if (response.has("head") && response.get("head").has("sha")) {
            result.put("headSha", response.get("head").get("sha").asText());
        }
        if (response.has("base") && response.get("base").has("sha")) {
            result.put("baseSha", response.get("base").get("sha").asText());
        }

        return result;
    }
}

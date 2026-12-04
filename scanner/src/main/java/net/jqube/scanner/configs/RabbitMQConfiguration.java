package net.jqube.scanner.configs;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.config.SimpleRabbitListenerContainerFactory;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(ScannerProperties.class)
public class RabbitMqConfiguration {

    @Bean
    public TopicExchange scanCommandExchange(ScannerProperties properties) {
        return ExchangeBuilder
                .topicExchange(properties.getRabbitmq().getScanCommandExchange())
                .durable(true)
                .build();
    }

    @Bean
    public TopicExchange scanResultExchange(ScannerProperties properties) {
        return ExchangeBuilder
                .topicExchange(properties.getRabbitmq().getScanResultExchange())
                .durable(true)
                .build();
    }

    @Bean
    public DirectExchange scanDeadLetterExchange(ScannerProperties properties) {
        return ExchangeBuilder
                .directExchange(properties.getRabbitmq().getScanDeadLetterExchange())
                .durable(true)
                .build();
    }

    @Bean
    public Queue scanJobQueue(ScannerProperties properties) {
        return QueueBuilder
                .durable(properties.getRabbitmq().getScanJobQueue())
                .quorum()
                .deadLetterExchange(properties.getRabbitmq().getScanDeadLetterExchange())
                .deadLetterRoutingKey(properties.getRabbitmq().getScanDeadLetterRoutingKey())
                .build();
    }

    @Bean
    public Queue scanResultQueue(ScannerProperties properties) {
        return QueueBuilder
                .durable(properties.getRabbitmq().getScanResultQueue())
                .quorum()
                .deadLetterExchange(properties.getRabbitmq().getScanDeadLetterExchange())
                .deadLetterRoutingKey(properties.getRabbitmq().getScanDeadLetterRoutingKey())
                .build();
    }

    @Bean
    public Queue scanDeadLetterQueue(ScannerProperties properties) {
        return QueueBuilder
                .durable(properties.getRabbitmq().getScanDeadLetterQueue())
                .quorum()
                .build();
    }

    @Bean
    public Queue verificationJobQueue(ScannerProperties properties) {
        return QueueBuilder
                .durable(properties.getRabbitmq().getVerificationJobQueue())
                .quorum()
                .deadLetterExchange(properties.getRabbitmq().getScanDeadLetterExchange())
                .deadLetterRoutingKey(properties.getRabbitmq().getScanDeadLetterRoutingKey())
                .build();
    }

    @Bean
    public Binding verificationJobBinding(Queue verificationJobQueue, TopicExchange scanCommandExchange, ScannerProperties properties) {
        return BindingBuilder
                .bind(verificationJobQueue)
                .to(scanCommandExchange)
                .with(properties.getRabbitmq().getVerificationRequestedRoutingKey());
    }

    @Bean
    public Binding scanJobBinding(Queue scanJobQueue, TopicExchange scanCommandExchange, ScannerProperties properties) {
        return BindingBuilder
                .bind(scanJobQueue)
                .to(scanCommandExchange)
                .with(properties.getRabbitmq().getScanRequestedRoutingKey());
    }

    @Bean
    public Binding scanResultBinding(Queue scanResultQueue, TopicExchange scanResultExchange, ScannerProperties properties) {
        return BindingBuilder
                .bind(scanResultQueue)
                .to(scanResultExchange)
                .with(properties.getRabbitmq().getScanCompletedRoutingKey());
    }

    @Bean
    public Binding scanDeadLetterBinding(Queue scanDeadLetterQueue, DirectExchange scanDeadLetterExchange, ScannerProperties properties) {
        return BindingBuilder
                .bind(scanDeadLetterQueue)
                .to(scanDeadLetterExchange)
                .with(properties.getRabbitmq().getScanDeadLetterRoutingKey());
    }

    @Bean
    public ObjectMapper objectMapper() {
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());
        return objectMapper;
    }

    @Bean
    public Jackson2JsonMessageConverter jacksonMessageConverter(ObjectMapper objectMapper) {
        return new Jackson2JsonMessageConverter(objectMapper);
    }

    @Bean
    public RabbitTemplate rabbitTemplate(ConnectionFactory connectionFactory, Jackson2JsonMessageConverter messageConverter) {
        RabbitTemplate template = new RabbitTemplate(connectionFactory);
        template.setMessageConverter(messageConverter);
        return template;
    }

    @Bean
    public SimpleRabbitListenerContainerFactory rabbitListenerContainerFactory(
            ConnectionFactory connectionFactory,
            Jackson2JsonMessageConverter messageConverter,
            ScannerProperties properties
    ) {
        SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
        factory.setConnectionFactory(connectionFactory);
        factory.setMessageConverter(messageConverter);
        factory.setAcknowledgeMode(AcknowledgeMode.MANUAL);
        factory.setPrefetchCount(1);
        factory.setConcurrentConsumers(1);
        factory.setMaxConcurrentConsumers(properties.getScanner().getConcurrency().getMaxConcurrentJobs());
        factory.setDefaultRequeueRejected(false);
        return factory;
    }
}

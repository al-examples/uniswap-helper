import { NestFactory } from '@nestjs/core';
import { AppModule } from '@/app.module';
import { AppConfig, Configuration } from '@/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule.register());
  // app.enableVersioning({
  //   type: VersioningType.URI,
  // });
  app.enableCors({});

  const swagger_config = new DocumentBuilder()
    .setTitle('Gas usage API')
    .setVersion('0.1')
    .build();

  const documentFactory = () =>
    SwaggerModule.createDocument(app, swagger_config);
  SwaggerModule.setup('docs', app, documentFactory);

  const appConfig = app.get<AppConfig>(Configuration.KEY);

  await app.listen(appConfig.port);

  console.log(`Application is running on: ${await app.getUrl()}`);
}

bootstrap().catch(err => {
  console.error(err);
  process.exit(1);
});

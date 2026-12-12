# Курс 0.4.1

**[Скачать APK для Android](https://github.com/Sofer04/kurs-drive/releases/latest/download/Kurs-0.4.1.apk)**

Без ключа приложение открывает OpenStreetMap. Для подключения Яндекс Карт и пробок выберите «Настройки → Ключ Яндекс MapKit». Ключ хранится на устройстве.

Навигатор для Android-магнитол с горизонтальным экраном. Яндекс MapKit отвечает за карту, слой пробок, поиск и автомобильные маршруты. В меню слоёв можно выбрать резервную карту OpenStreetMap. Управление Яндекс Музыкой работает через медиасеанс приложения на самой магнитоле.

[Установка и использование](Курс-0.4.txt)

## Сборка

Для проверки использовались JDK 21, Android SDK Platform 35, Build Tools 35.0.0 и Node.js 24. Gradle Wrapper входит в проект. Укажите путь к SDK через ANDROID_HOME или local.properties.

Для сборки ключ не требуется. Идентификатор приложения — ru.kurs.drive.

Из корня проекта в PowerShell выполните

~~~powershell
npm.cmd ci
npm.cmd run build
.\gradlew.bat assembleDebug
~~~

APK появится в build/outputs/apk/debug/. После изменения интерфейса повторите npm.cmd run build перед вызовом Gradle. Для выпуска используйте assembleRelease и подпишите полученный APK отдельно. Для обновления уже установленной версии нужна исходная подпись.

## Проект

- src/Drive.java подключает MapKit, WebView, GPS, синтез речи и управление плеером.
- src/Routing.java выполняет поиск и расчёт маршрутов Яндекса.
- main.js, index.html и style.css содержат интерфейс и логику ведения.
- atlas.js отображает резервную карту. Данные © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), картографические тайлы [OpenFreeMap](https://openfreemap.org/).
- signals.json содержит выборку светофоров из OpenStreetMap для центра Москвы. example.json содержит пример маршрута OSRM.

Проверено на эмуляторе Android 14. Работа на реальной магнитоле, голосовые команды в движении и управление установленной Яндекс Музыкой требуют отдельной проверки.

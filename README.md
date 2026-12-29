<a href="#установка"><picture><source media="(prefers-reduced-motion: reduce) and (max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/cover-phone-dark.png"><source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/cover-phone-light.png"><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/cover-dark.png"><source media="(prefers-reduced-motion: reduce)" srcset="docs/cover-light.png"><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/cover-phone-dark.webp"><source media="(max-width: 600px)" srcset="docs/cover-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.webp"><img src="docs/cover-light.webp" width="100%" alt="Формула сама узнает цену на Ozon и Wildberries. Таблица: в строке формул =WB(), под ней зелёные ячейки с ценами трёх товаров"></picture></a>

<h1 align="center">Цены Ozon и Wildberries в Google Таблице</h1>

<p align="center">
  Дайте формуле артикулы, и рядом появятся цены, остатки и рейтинг с Ozon и Wildberries.
</p>

<p align="center"><a href="#установка"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/plate-dark.png"><img src="docs/plate-light.png" width="264" alt="Установить формулы"></picture></a></p>

<p align="center"><a href="examples/primer.csv">Посмотреть пример таблицы</a></p>

<a href="#как-написать-формулу"><picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/band-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/band-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/band-dark.png"><img src="docs/band-light.png" width="100%" alt="=WB() товары Wildberries, =OZON() товары Ozon, =WB_SEARCH() поиск Wildberries, =OZON_SEARCH() поиск Ozon"></picture></a>

## Что умеют формулы

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-1-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-1-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-1-dark.png"><img src="docs/strip-1-light.png" width="100%" alt=""></picture>

### Получить цены без копирования

Обычно цены переносят в таблицу руками: открыли карточку, скопировали, вставили. Это долго и скучно.

Формула сама прочитает карточки по списку артикулов и поставит цены рядом. Одной хватит на весь столбец:

```
=WB(A2:A100; "цена, цена с кошельком, остаток")
```

Для Ozon то же самое:

```
=OZON(A2:A100; "цена по карте, остаток")
```

Цены показаны для Москвы.

### Обновить цены

В ячейках стоят цены на момент чтения. Чтобы прочитать свежие, допишите в конце число, а в следующий раз поменяйте его, например 2 на 3:

```
=WB(A2:A100; "цена"; 2)
```

### Добавить название, остаток и рейтинг

Если в ячейке есть артикул, формула подскажет, как товар называется, сколько его осталось и как его оценили покупатели. Всего 19 полей.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/fields-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/fields-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/fields-dark.png"><img src="docs/fields-light.png" width="100%" alt="Настольная лампа с артикулом 100000101 и девять ячеек: цена 2490, цена с кошельком 2415, старая цена 4990, остаток 36, рейтинг 4,9, отзывы 1240, в наличии, категория и ещё 11 полей"></picture>

### Найти свой товар в поиске

Формула покажет, на каком месте ваш товар по запросу. А ещё вставит фото и поможет посчитать скидку:

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/search-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/search-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/search-dark.png"><img src="docs/search-light.png" width="100%" alt="Товары для дома из поиска Wildberries по порядку, подушка на шестом месте"></picture>

| Что | Формула |
|---|---|
| Место своего товара в поиске, артикул в A2 | `=IFNA(VLOOKUP(A2; WB_SEARCH("подушка"; 100; "артикул, место"); 2; FALSE); "не найден")` |
| Фото товара в ячейке | `=IMAGE(WB(A2; "фото"))` |
| Скидка, если в C цена, а в D старая цена | `=1-C2/D2` |

## Установка

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-2-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-2-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-2-dark.png"><img src="docs/strip-2-light.png" width="100%" alt=""></picture>

Добавьте формулы в свою таблицу один раз, с компьютера.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/steps-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/steps-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/steps-dark.png"><img src="docs/steps-light.png" width="100%" alt="Три шага: откройте Apps Script, вставьте код, обновите таблицу и вставьте ключ"></picture>

1. Откройте таблицу и выберите **Расширения → Apps Script**. Там будет пустая заготовка `myFunction`, удалите её. Если в редакторе уже есть ваш код, не трогайте его и поставьте формулы в новую таблицу.
2. Откройте файл [`formulas.gs`](formulas.gs), нажмите **Copy raw file** над кодом, вставьте скопированное в редактор и нажмите **Сохранить**.
3. Обновите страницу с таблицей. Рядом со «Справкой» появится меню **Ozon и WB**. [Создайте ключ](https://app.mpdata.dev/keys?new=1&utm_source=github&utm_medium=readme&utm_content=ozon-wildberries-google-sheets) и вставьте его через **Ozon и WB → Вставить ключ**.

Данные даёт наш сервис [mpdata](https://mpdata.dev?utm_source=github&utm_medium=readme&utm_content=ozon-wildberries-google-sheets). Бесплатно 1 000 кредитов в месяц, карта не нужна. Этого хватит, чтобы 10 раз прочитать 100 товаров Wildberries.

<details>
<summary><b>Google пишет «Специалисты Google не проверяли это приложение»</b></summary>

Так Google встречает любой скрипт, который вы вставили сами. Нажмите **Перейти на сайт приложения**, отметьте **Выбрать все** и нажмите **Продолжить**. Скрипт получит доступ только к этой таблице и к сервису с ценами.

</details>

## Первая формула

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-3-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-3-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-3-dark.png"><img src="docs/strip-3-light.png" width="100%" alt=""></picture>

Соберите цены по своему списку:

1. Поставьте артикулы или ссылки на товары в столбец A, начиная с A2.
2. Встаньте в ячейку B2. Справа и ниже должно быть пусто.
3. Выберите площадку: `WB` или `OZON`.
4. Укажите столбец и поля: `=WB(A2:A100; "цена, рейтинг, название")`. Формула сама возьмёт артикулы из столбца, протягивать её вниз не нужно.
5. Нажмите **Enter**. Данные появятся в таблице.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/first-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/first-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/first-dark.png"><img src="docs/first-light.png" width="100%" alt="Лист Google Таблицы: формула =WB в ячейке B2 заполнила цену, рейтинг и название шести товаров"></picture>

Если в таблице американские настройки, ставьте в формулах `,` вместо `;`. Проверить их можно в **Файл → Настройки → Региональные настройки**.

## Как написать формулу

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-4-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-4-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-4-dark.png"><img src="docs/strip-4-light.png" width="100%" alt=""></picture>

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/anatomy-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/anatomy-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/anatomy-dark.png"><img src="docs/anatomy-light.png" width="100%" alt="=WB(A2:A100; &quot;цена, остаток&quot;; 2): где искать, артикулы, поля и обновить"></picture>

### `WB` и `OZON`

Читают товары по артикулам.

- **артикулы**: один артикул, полная ссылка на товар или столбец `A2:A100`.
- **поля**: что узнать о товаре. Пишите через запятую в кавычках или укажите ячейки с заголовками: `=WB(A2:A100; B1:E1)`. Если ничего не указать, придёт цена.
- **обновить**: любое число, можно не писать. Поменяйте его, и формула прочитает данные заново. Иначе ответ хранится 6 часов.

Справа и ниже формулы оставьте пустые ячейки под ответ. Если площадка чего-то не показывает, формула так и напишет.

<details>
<summary><b>19 полей</b></summary>

| Поле | По-английски | Что придёт |
|---|---|---|
| `цена` | `price` | Цена для всех, без карт и кошельков |
| `цена по карте`, `цена с кошельком` | `special_price` | Цена по карте Ozon Банка и банков-партнёров или с WB Кошельком |
| `условие цены` | `special_price_for` | Кому доступна эта цена |
| `старая цена` | `old_price` | Зачёркнутая |
| `цена от` | `price_is_from` | TRUE, если это цена самого дешёвого размера, а остальные могут стоить дороже |
| `остаток` | `stock` | Сколько штук показывает площадка. Меняется от продаж, поставок и возвратов |
| `точность остатка` | `stock_precision` | «точно», «не меньше» или «примерно» |
| `наличие`, `в наличии` | `availability`, `in_stock` | Словами или TRUE/FALSE |
| `рейтинг`, `отзывы` | `rating`, `review_count` | Средняя оценка и число отзывов. На Ozon общие для всех вариантов товара |
| `бренд`, `продавец`, `категория` | `brand`, `seller`, `category` | Названия |
| `характеристики` | `characteristics` | Все в одной ячейке |
| `артикул`, `название`, `ссылка` | `id`, `title`, `url` | |
| `фото` | `image` | Адрес главного фото |

Под пустым заголовком столбец останется пустым.

</details>

### `WB_SEARCH` и `OZON_SEARCH`

Ищут товары по запросу: `=WB_SEARCH(запрос; сколько; поля; обновить)`. Строка на каждый товар, в том порядке, в котором их показывает площадка.

- **запрос**: что искать, например `"подушка"`.
- **сколько**: от 1 до 100. Без числа придёт 10.
- **поля**: те же, кроме категории и характеристик, и ещё три: `место`, `реклама` (только Wildberries) и `по запросу`.

<details>
<summary><b>Что значат эти поля</b></summary>

- `место` (`position`): номер в поиске вместе с рекламой, у похожих товаров пусто.
- `реклама` (`sponsored`): оплачено ли место на Wildberries.
- `по запросу` (`matches_query`): FALSE, если по запросу товаров больше нет и площадка показала похожий.
- Продавца, условие цены и цену для всех у товара Ozon даёт `=OZON(артикул; "цена, продавец")`.

</details>

## Поделиться таблицей

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-5-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-5-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-5-dark.png"><img src="docs/strip-5-light.png" width="100%" alt=""></picture>

Таблицу можно открыть другому человеку или отдать ему копию.

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/share-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/share-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/share-dark.png"><img src="docs/share-light.png" width="100%" alt="Дать доступ: та же таблица, ключ владельца. Отдать копию: те же формулы, свои товары"></picture>

**Дать доступ.** Формулы работают с ключом владельца таблицы, и кредиты тратятся его. Кто может менять таблицу, тот может узнать и ключ, поэтому посторонним давайте только просмотр.

**Отдать копию.** Если человеку нужны те же формулы, но свои товары, пусть нажмёт **Файл → Создать копию**. Скрипт скопируется вместе с таблицей, а ключ нет: человек вставит свой.

## Сколько это стоит

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-6-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-6-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-6-dark.png"><img src="docs/strip-6-light.png" width="100%" alt=""></picture>

Формулы бесплатные, кредиты тратятся на чтение данных. За товар Ozon с ценой по карте уйдёт 1 кредит, с ценой для всех 3:

| Что читает формула | Кредитов |
|---|---|
| Wildberries, любые поля | 1 за товар |
| Ozon: цена по карте, старая цена, остаток, наличие, название, фото, ссылка | 1 за товар |
| Ozon, если есть хотя бы одно другое поле, например `цена` или `рейтинг` | 3 за товар |
| Поиск Wildberries | 1 примерно за 100 строк |
| Поиск Ozon | 1 примерно за 8 строк |

Кредиты обновляются раз в месяц, дата видна в кабинете на странице [«Оплата»](https://app.mpdata.dev/billing?utm_source=github&utm_medium=readme&utm_content=ozon-wildberries-google-sheets). Если нужно больше, есть [тарифы](https://mpdata.dev/pricing?utm_source=github&utm_medium=readme&utm_content=ozon-wildberries-google-sheets).

<details>
<summary><b>Как не потратить лишнее</b></summary>

- Через 6 часов любая правка списка читает его заново целиком. Если раз в день добавлять артикул к 100 товарам, 1 000 кредитов кончится за 10 дней. Чтобы этого не было, скопируйте готовые строки, вставьте их через **Правка → Специальная вставка → Только значения**, а новые артикулы читайте отдельной формулой.
- Для Ozon берите все поля одной формулой. Две формулы на 100 товаров, сначала `цена по карте`, потом `цена`, стоят 400 кредитов, а одна с обоими полями 300.
- Если вы уже искали 100 строк, поиск того же запроса на 10 строк возьмёт сохранённые данные бесплатно.
- Чтобы прочитать весь список заново, поменяйте **обновить** или выберите **Ozon и WB → Очистить сохранённые данные**, а потом измените формулу. Кредиты спишутся за весь список.
- Если товара нет или поиск пуст, первые 100 таких ответов за день бесплатны, дальше по кредиту.

</details>

<details>
<summary><b>Если товаров много</b></summary>

Google отводит формуле 30 секунд, поэтому большой список читается частями. Если внизу написано «не успели прочитать», поменяйте в формуле `A2:A100` на `A2:A101`: она дочитает остальное, а за прочитанное кредиты второй раз не спишутся. В одной таблице держите до 800 товаров, остальные вынесите в другую.

Цену для всех на Ozon берите частями по 10–15 товаров: на бесплатном тарифе за 10 секунд можно прочитать 10 карточек. С полем `цена по карте` за один запрос приходит 12 товаров.

</details>

## Что делать с ошибкой

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/strip-7-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/strip-7-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/strip-7-dark.png"><img src="docs/strip-7-light.png" width="100%" alt=""></picture>

В одной ячейке будет `#ERROR!`: наведите на неё, и появится причина. В списке причина написана прямо в строке.

| Текст | Что делать |
|---|---|
| Нужен бесплатный ключ | Владельцу таблицы выбрать **Ozon и WB → Вставить ключ**, затем поменять в формуле `A2:A100` на `A2:A101` |
| Не хватает кредитов | Посмотреть в кабинете на странице [«Оплата»](https://app.mpdata.dev/billing?utm_source=github&utm_medium=readme&utm_content=ozon-wildberries-google-sheets), когда придут новые |
| Слишком много запросов сразу, данные сейчас не пришли, не успели прочитать | Через минуту поменять `A2:A100` на `A2:A101`: за прочитанное кредиты второй раз не спишутся. В формуле для одного товара или поиска поменять **обновить** |
| Результат не помещается, Google просит освободить ячейки | Очистить ячейки справа и ниже формулы |

<details>
<summary><b>Остальные ошибки</b></summary>

| Текст | Что делать |
|---|---|
| mpdata не принял ключ | Скопировать ключ целиком или создать новый |
| Google не смог обратиться к mpdata | Проверить, что вы разрешили скрипту доступ, и повторить так же |
| Нужен один столбец с артикулами | Указать диапазон вида `A2:A100` |
| нет такого товара | Проверить артикул и площадку: один номер на Ozon и Wildberries означает разные товары |
| нет поля «…» | Выбрать поле из списка в той же ошибке, кредиты за неё не списываются |
| Exceeded maximum execution time | Google остановил формулу. Поменять `A2:A100` на `A2:A101`: прочитанное уже сохранено |

**Ozon и WB → Проверить ключ** покажет, работает ли ваш ключ.

</details>

Остались вопросы? Напишите в [Issues](https://github.com/mpdata-dev/ozon-wildberries-google-sheets/issues) или на support@mpdata.dev, ответим. Ключ не присылайте.

<a href="https://github.com/mpdata-dev/ozon-wb-price-watch"><picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/next-phone-dark.png"><source media="(max-width: 600px)" srcset="docs/next-phone-light.png"><source media="(prefers-color-scheme: dark)" srcset="docs/next-dark.png"><img src="docs/next-light.png" width="100%" alt="Сообщение в Telegram, когда товар подешевел: для этого есть бот цен Ozon и Wildberries"></picture></a>

<sub>Товары, артикулы и цифры на картинках и в примере выдуманы.</sub>

*Ozon and Wildberries prices, stock and search in Google Sheets: `=OZON()` and `=WB()` formulas.*

Лицензия [MIT](LICENSE). Лицензии использованного кода: [THIRD_PARTY.md](THIRD_PARTY.md).

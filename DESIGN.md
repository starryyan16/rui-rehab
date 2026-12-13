# rui 双端网页演示

参考用户给出的浅色研究笔记窗口，保留白底、黑色大标题、蓝色操作、圆形头像、顶栏分区与桌面窗口控制点。正文密度按日常接待和单手操作调整。截图内的研究提示、人物和型号不属于产品内容。

底色 #F6F7FB，纸面 #FFFFFF，主文字 #171A22，次文字 #5F6879，操作蓝 #155BE3，风险色 #B1452A。优先使用系统中文黑体和 Apple 系统字，日期、时间和数据用等宽数字。大标题 28–36，正文 15–17，小标签 12–14。间距以 4 为基准，正文左对齐，日历和分段按钮居中。

桌面方案草图
    [侧栏] [页名       双端切换       操作]
    [    ] [问候和当日统计           湖面]
    [    ] [预约周历与名单] [待办与趋势]

手机方案草图
    [双端切换         头像]
    [当前任务与主操作    ]
    [下一步 / 最近记录   ]
    [可滚动的内容        ]
    [悬浮主导航          ]

初稿把数字拆成四张独立卡，容易让人忽略实际预约。改为一张横向湖景，把同一天的数据放在一起，所有数字直达相应记录。水面与呼吸波纹呼应居家用户端，信息区保持纯色。玻璃效果限于导航、控制器和弹层，表格和正文采用高对比度实体底色。交互区域优先 44 CSS 像素，保留系统缩放、键盘操作、焦点提示、安全区和减少动态效果设置。

网页以原生 HTML、CSS 和 JavaScript 实现，参考 Apple Human Interface Guidelines 中的[布局](https://developer.apple.com/design/human-interface-guidelines/layout)、[材质](https://developer.apple.com/design/human-interface-guidelines/materials)和[辅助功能](https://developer.apple.com/design/human-interface-guidelines/accessibility)。网页可部署在普通静态服务器，不依赖原生 SwiftUI 运行环境。

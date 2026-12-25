# pstack-orca

pstack-orca 把上游 pstack 的技能与角色安装到用户的 Agent CLI，并在 Orca 内按职责派工。

## Language

**Config store（配置存储）**:
本插件在用户机器上保存的全部用户级状态，包括角色路由、归属记录和用户自定义的 prompt。不包含已安装的技能文件，也不包含 Orca 自身的设置。
_Avoid_: 设置文件、数据库、prompts store

**Ownership record（归属记录）**:
一份清单，说明某个 host 下哪些文件由本插件安装，以及安装时的内容。不在清单内的文件属于用户，插件不得修改或删除。
_Avoid_: manifest、安装日志、注册表

# Echoes 上海单机部署与迁移

上海 ECS 上运行 `app` 和 PostgreSQL 17（`db`），由 `caddy` 对私人书房统一鉴权并管理 HTTPS。主机与域名的首年合计授权上限为 ¥140，AI 单独沿用原库的累计 ¥20 上限。实际域名、备案与购买状态见 [产品上下文](../PRODUCT_CONTEXT.md)。

## 准备主机

域名由主人选定并实名，首次备案或新增接入由本人完成。在 ICP 备案通过后再将域名 A 记录指向上海实例并开放 TCP 80、443，SSH 管理入口限制为管理员来源。按要求展示备案号并办理网站开通后的公安联网备案。[个人网站备案指南](https://help.aliyun.com/zh/icp-filing/basic-icp-service/getting-started/quick-start-for-icp-filing-for-personal-websites)

以下 Mac 命令在仓库根目录执行。`cloud` 填已核对服务器指纹、有权管理 Docker 和 `/etc/echoes` 的 SSH 别名。云端命令按 Linux 管理员 shell 编写，主机需有 Docker Engine、Compose v2 和公网出站网络。

```bash
read -r -p '上海服务器 SSH 别名：' cloud  # 使用 Bash
set -e -o pipefail
docker buildx build --platform linux/amd64 --load -t echoes-app:0.24-amd64 .
docker save echoes-app:0.24-amd64 | gzip | ssh "$cloud" 'gzip -dc | docker load'
ssh "$cloud" 'install -d -m 700 /opt/echoes/deploy /etc/echoes /var/backups/echoes'
scp deploy/compose.yaml deploy/Caddyfile "$cloud:/opt/echoes/deploy/"
scp "$HOME/.config/echoes/server.env" "$cloud:/etc/echoes/provider.env"
tr ':' ' ' < "$HOME/.config/echoes/mobile/reader.htpasswd" |
  ssh "$cloud" 'umask 077; cat > /etc/echoes/reader-auth'
```

最后一条仅传现有手机登录入口的 bcrypt 摘要。云端在 `/etc/echoes/cloud.env` 填写 `ECHOES_DOMAIN=已确认的完整域名`（纯主机名）。模型名、密钥沿用 `provider.env`；在云端首次初始化时单独生成数据库密码。下列 `dc` 函数在后续云端命令中通用。

```bash
umask 077
test -s /etc/echoes/db-password || openssl rand -hex 32 > /etc/echoes/db-password
chmod 700 /etc/echoes
chmod 444 /etc/echoes/{db-password,provider.env,reader-auth}
cd /opt/echoes
dc() { docker compose --env-file /etc/echoes/cloud.env -f deploy/compose.yaml "$@"; }
dc up -d --wait db
```

宿主机秘密目录仅管理员可进入，容器通过只读文件挂载取得各自所需的凭据。准备阶段只启动数据库，暂时关着 Caddy 和云端应用。

## 切换到云端

1. 先关闭旧公网入口，在 Mac 书房暂停正在编选的专题。等运行任务和待结算请求均为 0，正常终止该项目的 Uvicorn，保留本机 PostgreSQL。这样最后一次备份之后只有云端可以接受手记和模型请求。

```bash
docker compose exec -T db psql -X -At -U echoes -d echoes -c \
  "SELECT (SELECT count(*) FROM jobs WHERE state='running'), (SELECT count(*) FROM requests WHERE status='reserved');"
# 两项均为 0 后再操作。核对监听进程确为本项目，再向它发送 TERM。
echoes_pid=$(lsof -nP -tiTCP:8765 -sTCP:LISTEN)
case "$(ps -p "$echoes_pid" -o command=)" in
  *"uvicorn echoes.api:app --app-dir server"*) kill -TERM "$echoes_pid" ;;
  *) echo '监听进程与 Echoes 启动命令不匹配，请检查。'; exit 1 ;;
esac
while kill -0 "$echoes_pid" 2>/dev/null; do sleep 1; done
```

2. 在 Mac 私有目录保存最终转储和校验清单。清单逐表比较行数和包含所有字段的内容摘要，覆盖原文、来源链接、段落锚点、手记、陈列以及 `budget` 和 `requests`。

```bash
umask 077
backup=$(mktemp -d "$HOME/echoes-migration.XXXXXX")
docker compose exec -T db pg_dump -U echoes -d echoes -Fc --no-acl > "$backup/echoes.dump"
cat > "$backup/check.sql" <<'SQL'
SELECT format(
  'SELECT %L,count(*),md5(coalesce(string_agg(h, %L ORDER BY h COLLATE "C"),%L)) FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,%L)),%L) h FROM public.%I t) x',
  tablename,'','','UTF8','hex',tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
docker compose exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U echoes -d echoes \
  < "$backup/check.sql" > "$backup/source.manifest"
scp -r "$backup" "$cloud:/var/backups/echoes/"
basename "$backup"  # 对应云端备份子目录
```

3. 在云端填入上一步打印的目录名。从空库一次性恢复。已有运行数据时另建恢复目标，避免覆盖后来新增的手记或费用。

```bash
set -eu
read -r -p '迁移备份子目录名：' archive
restore=/var/backups/echoes/$archive
test "$(dc exec -T db psql -XqAt -U echoes -d echoes -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname='public'")" = 0
dc exec -T db pg_restore --single-transaction --exit-on-error --no-owner --no-acl \
  -U echoes -d echoes < "$restore/echoes.dump"
dc exec -T db psql -XqAt -v ON_ERROR_STOP=1 -U echoes -d echoes \
  < "$restore/check.sql" > "$restore/restored.manifest"
cmp "$restore/source.manifest" "$restore/restored.manifest"
dc up -d --wait app
# 域名解析、备案及安全组均就绪后
dc up -d caddy
dc ps
```

4. 在手机 Safari 用域名打开 `/#/study`。匿名打开 `/api/library` 应要求登录；登录后用两个词找回旧原段和关联手记。确认 `/api/budget` 与迁移前的累计值相同，再保存并重开一条真实手记。到此之后以云端数据库为准，本机旧站保持停止。

## 备份与回退

在云端用相同的 `dc` 函数创建新备份，定期把转储经 SSH 取回 Mac 的私有目录，并在独立空库用上述恢复命令抽查。保留 `/etc/echoes` 的私有备份以及 Compose 的数据库卷和 Caddy 证书卷。

```bash
umask 077
save=/var/backups/echoes/echoes-$(date -u +%Y%m%dT%H%M%SZ).dump
dc exec -T db pg_dump -U echoes -d echoes -Fc --no-acl > "$save.partial" &&
  mv "$save.partial" "$save"
```

云端尚未写入任何新数据时，可先停 `dc stop caddy app`，再在 Mac 用 `bash scripts/dev-local.sh` 恢复原书房。一旦云端接受了写入或付费请求，先停止入口并等待费用结算，停止 `app` 后转储最新云库，恢复到新建的本地 PostgreSQL 17 数据卷并比对清单，再切回该库。回退使用最新账本，避免恢复旧快照后重复支出。

**本机演练（2026-12-12）**：从同一个只读快照导出实际试用库，在断网的临时 PostgreSQL 17 容器恢复，24 张表的行数与内容摘要全部一致。核对了 18 篇来源、25 个版本、151 段原文、12 条专题出处、3 条手记和 216 条费用请求，累计上界 ¥1.053896。源库陈列为 0，另在隔离库用 1 件测试陈列验证了位置与原段共同恢复。演练未调用模型，临时容器及转储已删除。正式上海机器与 iPhone Safari 的结果应以实际上线验收补记。

import React, { useState } from 'react';
import { Form, Input, Button, Card, message, Checkbox, Alert } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth.store';
import { authService, LoginDTO } from '../../services/auth.service';

const MAX_FAILURES = 5;
const LOCK_DURATION_SECONDS = 15 * 60;

const Login: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // V5登录规格1.3：失败计数/423锁定倒计时/表单级错误Alert
  const [failCount, setFailCount] = useState(0);
  const [lockRemaining, setLockRemaining] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const { login } = useAuthStore();
  const [form] = Form.useForm();

  // 锁定倒计时（规格1.3）
  const locked = lockRemaining > 0;
  React.useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => {
      setLockRemaining((sec) => {
        if (sec <= 1) {
          clearInterval(timer);
          setFailCount(0);
          setFormError(null);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [locked, lockRemaining]);

  // 从本地存储恢复邮箱
  React.useEffect(() => {
    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      form.setFieldsValue({ email: savedEmail });
      setRememberMe(true);
    }
  }, [form]);

  const onFinish = async (values: LoginDTO) => {
    if (lockRemaining > 0) return; // 锁定期间禁止提交

    const redirectPath = searchParams.get('redirect') || '/dashboard';
    setLoading(true);
    setFormError(null);
    try {
      const response = await authService.login(values);
      const { accessToken, user } = response;

      // 保存Token
      login(user, accessToken);

      // 记住邮箱
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', values.email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }

      message.success('登录成功！');
      navigate(redirectPath);
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 423) {
        // 规格1.3：账号锁定→按钮禁用；N取服务端retryAfter向上取整分钟（Designer裁定，避免客户端秒级漂移）
        setFailCount(MAX_FAILURES);
        const body = (error as { response?: { data?: { retryAfter?: number } } }).response?.data;
        const retryAfterSec = typeof body?.retryAfter === 'number' ? body.retryAfter : LOCK_DURATION_SECONDS;
        setLockRemaining(retryAfterSec);
        setFormError(`账号已锁定，请${Math.ceil(retryAfterSec / 60)}分钟后重试`);
      } else if (status === 401 || status === 400) {
        const next = Math.min(failCount + 1, MAX_FAILURES);
        setFailCount(next);
        setFormError(`账号或密码错误（第${next}/${MAX_FAILURES}次）`);
      } else {
        setFormError('网络异常，请检查连接后重试');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      }}
    >
      <Card
        style={{
          width: 450,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <h1 style={{ fontSize: 28, marginBottom: 8, color: '#667eea' }}>
            Agent任务管理系统
          </h1>
          <p style={{ color: '#999', fontSize: 14 }}>登录您的账户</p>
        </div>

        {searchParams.get('expired') === '1' && (
          <Alert
            type="warning"
            showIcon
            message="会话已过期，请重新登录"
            style={{ marginBottom: 16 }}
          />
        )}

        {formError && (
          <Alert
            type={lockRemaining > 0 ? 'error' : 'warning'}
            showIcon
            message={
              lockRemaining > 0
                ? `账号已锁定，请${Math.ceil(lockRemaining / 60)}分钟后重试`
                : formError
            }
            style={{ marginBottom: 16 }}
          />
        )}

        <Form
          form={form}
          name="login"
          onFinish={onFinish}
          autoComplete="off"
          size="large"
          layout="vertical"
          disabled={lockRemaining > 0}
        >
          <Form.Item
            name="email"
            label="邮箱"
            rules={[
              { required: true, message: '请输入邮箱地址' },
              { type: 'email', message: '请输入有效的邮箱地址' },
            ]}
          >
            <Input
              prefix={<MailOutlined />}
              placeholder="example@email.com"
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="密码"
            rules={[
              { required: true, message: '请输入密码' },
              { min: 6, message: '密码至少6位' },
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="请输入密码"
            />
          </Form.Item>

          <Form.Item>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Checkbox
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              >
                记住邮箱
              </Checkbox>
              <Link to="/forgot-password" style={{ fontSize: 14 }}>
                忘记密码？
              </Link>
            </div>
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              disabled={lockRemaining > 0}
              style={{ height: 48, fontSize: 16 }}
            >
              {lockRemaining > 0 ? '已锁定' : '登录'}
            </Button>
          </Form.Item>

          <div style={{ textAlign: 'center', marginTop: 16 }}>
            <span style={{ color: '#999' }}>还没有账户？</span>
            <Link to="/register" style={{ marginLeft: 8 }}>
              立即注册
            </Link>
          </div>
        </Form>

        <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid #f0f0f0' }}>
          <p style={{ fontSize: 12, color: '#999', textAlign: 'center' }}>
            测试账户：admin@example.com / 123456
          </p>
        </div>
      </Card>
    </div>
  );
};

export default Login;

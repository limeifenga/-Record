const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const { existsSync } = require('fs');
const fileUpload = require('express-fileupload');
const mammoth = require('mammoth');


const app = express();
const PORT = 3005;


app.use(fileUpload());
app.use(express.static(path.join(__dirname, 'public'))); // 静态文件服务
app.use(express.json()); // 解析JSON请求体 // 其他中间件

// 中间件：统一封装API响应
app.use((req, res, next) => {
  res.apiSuccess = (data) => {
    res.json({ success: true, data });
  };
  res.apiError = (message) => {
    res.json({ success: false, message });
  };
  next();
});

// 简单 token 验证中间件
async function  authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // 提取 Bearer token

  const filePath = path.join(__dirname, 'public/file/users.json');
  const data = await fs.readFile(filePath, 'utf8');
  const users = JSON.parse(data).users;

  const user = users.find(u => u.token === token);
  
  if (user) {
    req.user = { role: user.username};
    next(); // token 正确，继续执行
  } else {
    res.status(401).apiError('未授权访问');
  }
}

// 登录接口
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).apiError('用户名和密码不能为空');
  }

  try {
    const filePath = path.join(__dirname, 'public/file/users.json');
    const data = await fs.readFile(filePath, 'utf8');
    const users = JSON.parse(data).users;

    const user = users.find(u => u.username === username && u.password === password);
 
    if (user) {
      res.apiSuccess({message:'登录成功', username, token: user.token});
    } else {
      res.status(401).apiError('用户名或密码错误');
    }
  } catch (error) {
    console.error('读取用户数据失败:', error);
    res.status(500).apiError('服务器内部错误');
  }
});

app.post('/api/convert', authenticateToken, async (req, res) => {

    if (!req.files || !req.files.wordFile) {
      return res.status(400).send('未上传文件');
  }

  try {
      const result = await mammoth.convertToHtml({ buffer: req.files.wordFile.data });
      res.apiSuccess({ html: result.value });
  } catch (error) {
      console.error(error);
      res.status(500).send('文档转换失败');
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 读取 info.json
app.get('/api/info', authenticateToken, async (req, res) => {
 
  try { 

    // 获取用户身份（这里假设 token 中包含角色信息，比如 req.user.role）
    const role = req.user?.role; 
   
    const filePath = path.join(__dirname, 'public/file', role+'_info.json');
    
    // 如果文件不存在则创建初始文件
    if (!existsSync(filePath)) {
      await fs.writeFile(filePath, JSON.stringify([], null, 2));
    }
    
    const data = await fs.readFile(filePath, 'utf8');
    res.apiSuccess(JSON.parse(data));
  } catch (err) {
    res.apiError('读取文件失败');
  }
});

// 更新 info.json
app.post('/api/info', authenticateToken, async (req, res) => {
  try {
    // 获取用户身份（这里 token 中包含角色信息
    const role = req.user?.role; 
    const filePath = path.join(__dirname, 'public/file', role+'_info.json');

    const newData = req.body;
    
    if (!newData) {
      return res.apiError('缺少数据');
    }
    
    await fs.writeFile(filePath, JSON.stringify(newData, null, 2));
    res.apiSuccess({ message: '数据更新成功' });
  } catch (err) {
    res.apiError('保存文件失败');
  }
});

// 处理404
app.use((req, res) => {
  res.status(404).send('Not Found');
});


app.listen(PORT, () => {
  console.log(`Express server running at http://192.168.0.1:${PORT}/`);
});
